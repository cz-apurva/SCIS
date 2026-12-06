# ═══════════════════════════════════════════════════════════════
#  BERT Priority Scoring Microservice — SCIS
#  Uses bert-base-uncased to score civic complaint text
#  Run: python bert_service.py
#  Listens on: http://localhost:5001
# ═══════════════════════════════════════════════════════════════

import os
import re
from flask import Flask, request, jsonify
from flask_cors import CORS
import torch
import torch.nn.functional as F
from transformers import BertTokenizer, BertModel

app = Flask(__name__)
CORS(app)

URGENT_PHRASES = [
    "dangerous safety hazard emergency urgent accident death injury",
    "flooding blocked drain sewage overflow disease contamination",
    "burst pipe water leakage road collapse structural damage",
    "pothole accident vehicle damage dangerous road condition",
    "no water supply power outage streetlight not working dark road",
]
LOW_PHRASES = [
    "minor inconvenience small issue cosmetic damage",
    "broken bench park maintenance aesthetic issue",
    "painting faded sign worn out minor repair needed",
]

tokenizer = None
model = None
urgent_embeddings = []
low_embeddings = []
model_ready = False


def get_embedding(text):
    """Get normalized BERT [CLS] token embedding as a PyTorch tensor."""
    inputs = tokenizer(
        text,
        return_tensors="pt",
        max_length=128,
        truncation=True,
        padding=True,
    )
    with torch.no_grad():
        outputs = model(**inputs)
    cls_embedding = outputs.last_hidden_state[:, 0, :].squeeze(0)
    return F.normalize(cls_embedding, p=2, dim=0)


def init_model():
    global tokenizer, model, urgent_embeddings, low_embeddings, model_ready
    try:
        print("Loading BERT model... (this takes 30-60 seconds on first run)")
        tokenizer = BertTokenizer.from_pretrained("bert-base-uncased")
        model = BertModel.from_pretrained("bert-base-uncased")
        model.eval()
        print("Computing reference embeddings...")
        urgent_embeddings = [get_embedding(p) for p in URGENT_PHRASES]
        low_embeddings = [get_embedding(p) for p in LOW_PHRASES]
        model_ready = True
        print("BERT ready.")
    except Exception as exc:
        model_ready = False
        print(f"BERT load failed ({exc}); keyword fallback active.")


def keyword_fallback_score(title, description, category):
    text = f"{title} {description} {category}".lower()
    high_words = [
        "accident", "burst", "flood", "flooding", "collapse", "danger",
        "emergency", "injury", "death", "sewage", "contamination", "fire",
        "hazard", "broken road", "no water", "cave",
    ]
    med_words = [
        "pothole", "overflow", "leakage", "leaking", "blocked", "dark",
        "street light", "garbage", "drain", "not working", "damage", "repair",
    ]
    low_words = [
        "bench", "paint", "faded", "cosmetic", "minor", "small", "worn",
        "sign", "aesthetic",
    ]
    score = 50
    for w in high_words:
        if w in text:
            score += 12
    for w in med_words:
        if w in text:
            score += 5
    for w in low_words:
        if w in text:
            score -= 8
    if category in ("Water Leakage", "Drainage Problem"):
        score += 8
    elif category == "Road Damage / Pothole":
        score += 6
    elif category == "Damaged Public Property":
        score -= 5

    score = max(0, min(100, round(score)))
    label = "High" if score >= 70 else "Medium" if score >= 40 else "Low"
    confidence = round(score / 100, 2)
    return float(score), label, confidence, "keyword-fallback"


def bert_priority_score(title, description, category):
    """Compute a 0-100 priority score from complaint text using PyTorch tensors."""
    combined_text = f"{title} {description} {category}".strip().lower()
    combined_text = re.sub(r"\s+", " ", combined_text)

    if not combined_text:
        return 50.0, "Medium", 0.5, "BERT (bert-base-uncased)"

    if not model_ready:
        return keyword_fallback_score(title, description, category)

    complaint_emb = get_embedding(combined_text)

    urgent_sims = [float(torch.dot(complaint_emb, e).item()) for e in urgent_embeddings]
    max_urgent = max(urgent_sims)
    avg_urgent = sum(urgent_sims) / len(urgent_sims)

    low_sims = [float(torch.dot(complaint_emb, e).item()) for e in low_embeddings]
    max_low = max(low_sims)

    net_urgency = (max_urgent * 0.7 + avg_urgent * 0.3) - (max_low * 0.5)
    raw_score = (net_urgency + 0.2) / 0.6 * 100.0
    score = round(max(0.0, min(100.0, raw_score)), 2)

    if score >= 70:
        label = "High"
        confidence = round(score / 100.0, 2)
    elif score >= 40:
        label = "Medium"
        confidence = round(score / 100.0, 2)
    else:
        label = "Low"
        confidence = round((100.0 - score) / 100.0, 2)

    return score, label, confidence, "BERT (bert-base-uncased)"


@app.route("/api/bert-priority", methods=["POST"])
def priority():
    data = request.get_json(silent=True)
    if not data:
        return jsonify({"error": "No data provided"}), 400

    title = data.get("title", "")
    description = data.get("description", "")
    category = data.get("category", "")

    if not title and not description:
        return jsonify({"error": "title or description required"}), 400

    score, label, confidence, method = bert_priority_score(title, description, category)

    return jsonify({
        "bert_score": score,
        "bert_label": label,
        "bert_confidence": confidence,
        "method": method,
        "input_text": f"{title} {description}"[:200],
    })


@app.route("/api/health", methods=["GET"])
def health():
    return jsonify({
        "status": "ok",
        "model": "bert-base-uncased" if model_ready else "keyword-fallback",
        "model_ready": model_ready,
    })


if __name__ == "__main__":
    init_model()
    port = int(os.environ.get("PORT", 5001))
    app.run(host="0.0.0.0", port=port, debug=False)
