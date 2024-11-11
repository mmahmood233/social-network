import React from 'react';
import { BrowserRouter as Router, Route, Routes, Navigate, Link, useLocation } from 'react-router-dom';
import Register from './components/Auth/Register';
import Login from './components/Auth/Login';
import Home from './components/Home';
import CreatePost from './components/Posts/CreatePost';

const Navigation = () => {
    const location = useLocation();
    const hideNavbar = ['/login', '/register'].includes(location.pathname);

    if (hideNavbar) return null;

    return (
        <nav className="main-nav">
            <div className="nav-brand">Social Network</div>
            <div className="nav-links">
                <Link to="/home">Home</Link>
                <Link to="/messages">Messages</Link>
                <Link to="/groups">Groups</Link>
                <Link to="/profile">Profile</Link>
            </div>
        </nav>
    );
};

const App: React.FC = () => {
    return (
        <div className="App">
            <Router>
                <Navigation />
                <Routes>
                    <Route path="/" element={<Navigate to="/login" replace />} />
                    <Route path="/register" element={<Register />} />
                    <Route path="/login" element={<Login />} />
                    <Route path="/home" element={<Home />} />
                    <Route path="/create-post" element={<CreatePost />} />
                </Routes>
            </Router>
        </div>
    );
};

export default App;
