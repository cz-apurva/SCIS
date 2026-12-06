import React, { useState, useEffect } from 'react';
import axios from 'axios';
import './App.css';
import { IssueProvider } from './IssueStore';
import Home               from './pages/Home';
import Login              from './pages/Login';
import Register           from './pages/Register';
import AuthorityLogin     from './pages/AuthorityLogin';
import Dashboard          from './pages/Dashboard';
import MapView            from './pages/MapView';
import ReportIssue        from './pages/ReportIssue';
import About              from './pages/About';
import AuthorityDashboard from './pages/AuthorityDashboard';
import Sidebar            from './components/Sidebar';

if (process.env.REACT_APP_API_URL) {
  axios.defaults.baseURL = process.env.REACT_APP_API_URL;
}

export default function App() {
  const [user,      setUser]   = useState(null);
  const [authority, setAuth]   = useState(null);
  const [screen,    setScreen] = useState('home');
  const [page,      setPage]   = useState('dashboard');

  useEffect(() => {
    const token = localStorage.getItem('token');
    if (token) {
      axios.defaults.headers.common['Authorization'] = `Bearer ${token}`;
    }
  }, []);

  const citizenLogin = (u) => {
    const token = localStorage.getItem('token');
    if (token) {
      axios.defaults.headers.common['Authorization'] = `Bearer ${token}`;
    }
    setUser(u);
    setScreen('citizen-app');
    setPage('dashboard');
  };

  const authorityLogin = (a) => {
    const token = localStorage.getItem('token');
    if (token) {
      axios.defaults.headers.common['Authorization'] = `Bearer ${token}`;
    }
    setAuth(a);
    setScreen('authority-app');
  };

  const logout = () => {
    localStorage.removeItem('token');
    delete axios.defaults.headers.common['Authorization'];
    setUser(null);
    setAuth(null);
    setScreen('home');
  };

  if (screen === 'home')            return <Home            onEnter={setScreen} />;
  if (screen === 'login')           return <Login           onLogin={citizenLogin}   onSwitch={() => setScreen('register')}       onBack={() => setScreen('home')} />;
  if (screen === 'register')        return <Register        onLogin={citizenLogin}   onSwitch={() => setScreen('login')}          onBack={() => setScreen('home')} />;
  if (screen === 'authority-login') return <AuthorityLogin  onLogin={authorityLogin} onBack={() => setScreen('home')} />;

  if (screen === 'authority-app' && authority) {
    return (
      <IssueProvider>
        <AuthorityDashboard authority={authority} onLogout={logout} />
      </IssueProvider>
    );
  }

  let activePage = <Dashboard user={user} onNavigate={setPage} />;
  if (page === 'map')    activePage = <MapView />;
  if (page === 'report') activePage = <ReportIssue user={user} onSuccess={() => setPage('dashboard')} />;
  if (page === 'about')  activePage = <About />;

  return (
    <IssueProvider>
      <div className="app-shell">
        <Sidebar user={user} page={page} onNavigate={setPage} onLogout={logout} />
        <main className="app-main">{activePage}</main>
      </div>
    </IssueProvider>
  );
}
