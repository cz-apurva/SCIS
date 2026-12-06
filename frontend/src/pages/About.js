import React from 'react';

function About() {
  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1 className="page-title">About SCIS</h1>
          <p className="page-sub">Smart Civic Infrastructure Monitoring &amp; Management System</p>
        </div>
      </div>

      <div style={{ padding: '0 20px 24px' }}>
        <div className="card">
          <p style={{ marginBottom: '12px', lineHeight: 1.7 }}>
            SCIS (Smart Civic Infrastructure System) enables citizens of Ghaziabad to report issues
            like potholes, garbage overflow, water leakage, drainage failures, and broken streetlights.
          </p>
          <p style={{ marginBottom: '12px', lineHeight: 1.7 }}>
            The platform provides real-time tracking, GIS-based mapping, BERT AI priority scoring,
            and analytics dashboards for Nagar Nigam authorities to manage city infrastructure efficiently.
          </p>
          <p style={{ lineHeight: 1.7 }}>
            This system improves transparency, accountability, and response time in urban governance.
          </p>
        </div>
      </div>
    </div>
  );
}

export default About;
