import React, { useState, useEffect, useRef } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import Cookies from 'js-cookie';
import { io } from 'socket.io-client';

export default function Navbar() {
    const navigate = useNavigate();
    const location = useLocation();

    const isActive = (path) => location.pathname === path;

    // Authentication & Role State
    const [userRole, setUserRole] = useState('guest');
    const [isAuthenticated, setIsAuthenticated] = useState(false);

    // Notification State
    const [notifications, setNotifications] = useState([]);
    const [isOpen, setIsOpen] = useState(false);
    const dropdownRef = useRef(null);

    // Filter unread notifications count
    const unreadCount = notifications.filter(n => !n.read).length;

    // --- Token Parsing, Auth Sync & Socket Initializer ---
    useEffect(() => {
        // Read token from localStorage or cookies
        const token = localStorage.getItem('token') || Cookies.get('token');
        
        if (!token || token === 'null' || token === 'undefined') {
            setIsAuthenticated(false);
            setUserRole('guest');
            return;
        }

        let currentUserId = null;
        try {
            const base64Url = token.split('.')[1];
            const parsedToken = JSON.parse(atob(base64Url));
            
            // Check if token is expired
            if (parsedToken.exp && parsedToken.exp * 1000 < Date.now()) {
                localStorage.removeItem('token');
                Cookies.remove('token', { path: '/' });
                setIsAuthenticated(false);
                setUserRole('guest');
                return;
            }

            // Sync user state and role
            currentUserId = parsedToken.id || parsedToken.user_id;
            setIsAuthenticated(true);
            setUserRole(parsedToken.role || 'user');

        } catch (e) {
            console.error("Token parsing error:", e);
            setIsAuthenticated(false);
            setUserRole('guest');
            return;
        }

        // Initialize socket instance
        const socket = io('https://diminish-waving-shore.ngrok-free.dev', {
            auth: { token },
            transports: ['websocket', 'polling'],
            reconnection: true,
            reconnectionAttempts: 5,
            reconnectionDelay: 1000
        });

        socket.on('connect', () => {
            if (currentUserId) {
                socket.emit('join_room', currentUserId);
            }
        });

        const addNotification = (notif) => {
            setNotifications((prev) => [
                {
                    id: notif.id || Date.now(),
                    title: notif.title || 'Notification',
                    message: notif.message || '',
                    createdAt: notif.createdAt || new Date(),
                    link: notif.link || '#',
                    read: false
                },
                ...prev
            ]);
        };

        // Event Listeners
        socket.on('new_announcement', addNotification);
        socket.on('notification', addNotification);

        if (currentUserId) {
            socket.on(`session_accepted_${currentUserId}`, (data) => {
                addNotification({
                    title: 'Session Active',
                    message: `Your session with ${data.coachName || 'a coach'} is now live!`,
                    link: `/sessions/${data.sessionId || ''}`
                });
            });

            socket.on(`session_scheduled_${currentUserId}`, (data) => {
                addNotification({
                    title: 'Session Scheduled',
                    message: `Your session with ${data.coachName || 'a coach'} has been booked.`,
                    link: '/sessions'
                });
            });
        }

        // Clean disconnect guard
        return () => {
            socket.off('new_announcement');
            socket.off('notification');
            if (currentUserId) {
                socket.off(`session_accepted_${currentUserId}`);
                socket.off(`session_scheduled_${currentUserId}`);
            }
            
            if (socket.connected) {
                socket.disconnect();
            } else {
                socket.once('connect', () => socket.disconnect());
            }
        };
    }, [location]); // Depend on location so user state stays synchronized on route updates

    // Close dropdown on click outside
    useEffect(() => {
        const handleClickOutside = (event) => {
            if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
                setIsOpen(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    const markAllAsRead = () => {
        setNotifications(prev => prev.map(n => ({ ...n, read: true })));
    };

    const handleLogout = async () => {
        try {
            await fetch('https://diminish-waving-shore.ngrok-free.dev/api/users/logout', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' }
            });
        } catch (err) {
            console.error("Backend logout clean failed:", err);
        }

        Cookies.remove('token', { path: '/' });
        localStorage.removeItem('token');
        setIsAuthenticated(false);
        setUserRole('guest');
        window.location.href = '/login';
    };

    return (
        <>
            {/* DESKTOP NAVBAR */}
            <header className="fixed top-0 left-0 w-full z-50 bg-surface/80 backdrop-blur-md shadow-[0px_4px_20px_rgba(5,139,3,0.05)] border-b border-outline-variant/10">
                <div className="flex items-center justify-between px-6 h-16 w-full max-w-screen-xl mx-auto">

                    {/* Dynamic Logo Click */}
                    <div
                        onClick={() => {
                            if (!isAuthenticated) navigate('/');
                            else if (userRole === 'coach') navigate('/coach-dashboard');
                            else if (userRole === 'admin') navigate('/admin-dashboard');
                            else navigate('/user-wall');
                        }}
                        className="flex items-center gap-2 cursor-pointer active:scale-95 transition-transform hover:opacity-80"
                    >
                        <span className="material-symbols-outlined text-primary text-3xl" style={{ fontVariationSettings: "'FILL' 1" }}>spa</span>
                        <h1 className="font-display-lg-mobile text-[20px] text-primary tracking-tight font-bold">Unsaid Wall</h1>
                    </div>

                    {/* Right Navigation Controls */}
                    <div className="flex items-center gap-4">

                        {/* DESKTOP LINKS */}
                        <div className="hidden md:flex items-center gap-6">
                            {!isAuthenticated && (
                                <>
                                    <button onClick={() => navigate('/guest-wall')} className={`font-label-sm font-semibold transition-colors cursor-pointer ${isActive('/guest-wall') ? 'text-primary bg-primary-container/20 px-4 py-2 rounded-full' : 'text-outline hover:text-primary'}`}>TheWall</button>
                                    <button onClick={() => navigate('/coach-directory')} className={`font-label-sm font-semibold transition-colors cursor-pointer ${isActive('/coach-directory') ? 'text-primary bg-primary-container/20 px-4 py-2 rounded-full' : 'text-outline hover:text-primary'}`}>Coaches</button>
                                    <button onClick={() => navigate('/resources')} className={`font-label-sm font-semibold transition-colors cursor-pointer ${isActive('/resources') ? 'text-primary bg-primary-container/20 px-4 py-2 rounded-full' : 'text-outline hover:text-primary'}`}>Resource Library</button>
                                    <button onClick={() => navigate('/announcements')} className={`font-label-sm font-semibold transition-colors cursor-pointer ${isActive('/announcements') ? 'text-primary bg-primary-container/20 px-4 py-2 rounded-full' : 'text-outline hover:text-primary'}`}>Announcements</button>
                                    <button onClick={() => navigate('/login')} className="py-2 px-6 bg-primary text-on-primary rounded-full font-label-sm font-bold hover:opacity-90 transition-opacity cursor-pointer">Login / Register</button>
                                </>
                            )}

                            {isAuthenticated && userRole === 'user' && (
                                <>
                                    <button onClick={() => navigate('/user-wall')} className={`font-label-sm font-semibold transition-colors cursor-pointer ${isActive('/user-wall') ? 'text-primary bg-primary-container/20 px-4 py-2 rounded-full' : 'text-outline hover:text-primary'}`}>TheWall</button>
                                    <button onClick={() => navigate('/emotion-journal')} className={`font-label-sm font-semibold transition-colors cursor-pointer ${isActive('/emotion-journal') ? 'text-primary bg-primary-container/20 px-4 py-2 rounded-full' : 'text-outline hover:text-primary'}`}>Journal</button>
                                    <button onClick={() => navigate('/coach-profile')} className={`font-label-sm font-semibold transition-colors cursor-pointer ${isActive('/coach-profile') ? 'text-primary bg-primary-container/20 px-4 py-2 rounded-full' : 'text-outline hover:text-primary'}`}>Coaches</button>
                                    <button onClick={() => navigate('/sessions')} className={`font-label-sm font-semibold transition-colors cursor-pointer ${isActive('/sessions') ? 'text-primary bg-primary-container/20 px-4 py-2 rounded-full' : 'text-outline hover:text-primary'}`}>Sessions</button>
                                    <button onClick={() => navigate('/resources')} className={`font-label-sm font-semibold transition-colors cursor-pointer ${isActive('/resources') ? 'text-primary bg-primary-container/20 px-4 py-2 rounded-full' : 'text-outline hover:text-primary'}`}>Resource Library</button>
                                    <button onClick={() => navigate('/announcements')} className={`font-label-sm font-semibold transition-colors cursor-pointer ${isActive('/announcements') ? 'text-primary bg-primary-container/20 px-4 py-2 rounded-full' : 'text-outline hover:text-primary'}`}>Announcements</button>
                                </>
                            )}

                            {isAuthenticated && userRole === 'coach' && (
                                <>
                                    <button onClick={() => navigate('/coach-dashboard')} className={`font-label-sm font-semibold transition-colors cursor-pointer ${isActive('/coach-dashboard') ? 'text-primary bg-primary-container/20 px-4 py-2 rounded-full' : 'text-outline hover:text-primary'}`}>Dashboard</button>
                                    <button onClick={() => navigate('/sessions')} className={`font-label-sm font-semibold transition-colors cursor-pointer ${isActive('/sessions') ? 'text-primary bg-primary-container/20 px-4 py-2 rounded-full' : 'text-outline hover:text-primary'}`}>Sessions</button>
                                    <button onClick={() => navigate('/resources')} className={`font-label-sm font-semibold transition-colors cursor-pointer ${isActive('/resources') ? 'text-primary bg-primary-container/20 px-4 py-2 rounded-full' : 'text-outline hover:text-primary'}`}>Resource Library</button>
                                    <button onClick={() => navigate('/announcements')} className={`font-label-sm font-semibold transition-colors cursor-pointer ${isActive('/announcements') ? 'text-primary bg-primary-container/20 px-4 py-2 rounded-full' : 'text-outline hover:text-primary'}`}>Announcements</button>
                                    <button onClick={() => navigate('/guest-wall')} className={`font-label-sm font-semibold transition-colors cursor-pointer ${isActive('/guest-wall') ? 'text-primary bg-primary-container/20 px-4 py-2 rounded-full' : 'text-outline hover:text-primary'}`}>TheWall</button>
                                </>
                            )}

                            {isAuthenticated && userRole === 'admin' && (
                                <>
                                    <button onClick={() => navigate('/admin-dashboard')} className={`font-label-sm font-semibold transition-colors cursor-pointer ${isActive('/admin-dashboard') ? 'text-primary bg-primary-container/20 px-4 py-2 rounded-full' : 'text-outline hover:text-primary'}`}>Admin Dashboard</button>
                                    <button onClick={() => navigate('/admin-moderation')} className={`font-label-sm font-semibold transition-colors cursor-pointer ${isActive('/admin-moderation') ? 'text-primary bg-primary-container/20 px-4 py-2 rounded-full' : 'text-outline hover:text-primary'}`}>Moderation</button>
                                    <button onClick={() => navigate('/announcements')} className={`font-label-sm font-semibold transition-colors cursor-pointer ${isActive('/announcements') ? 'text-primary bg-primary-container/20 px-4 py-2 rounded-full' : 'text-outline hover:text-primary'}`}>Announcements</button>
                                </>
                            )}
                        </div>

                        {/* 🔔 NOTIFICATION BELL DROPDOWN */}
                        {isAuthenticated && (
                            <div className="relative" ref={dropdownRef}>
                                <button
                                    onClick={() => {
                                        setIsOpen(!isOpen);
                                        if (!isOpen) markAllAsRead();
                                    }}
                                    className="relative p-2 rounded-full hover:bg-surface-container transition-colors cursor-pointer text-on-surface flex items-center justify-center"
                                >
                                    <span className="material-symbols-outlined text-2xl">notifications</span>
                                    {unreadCount > 0 && (
                                        <span className="absolute top-1 right-1 bg-error text-white text-[10px] font-bold w-4 h-4 rounded-full flex items-center justify-center animate-pulse">
                                            {unreadCount}
                                        </span>
                                    )}
                                </button>

                                {/* Dropdown Menu */}
                                {isOpen && (
                                    <div className="absolute right-0 mt-2 w-80 bg-surface border border-outline-variant/30 rounded-2xl shadow-xl overflow-hidden z-50">
                                        <div className="p-3 border-b border-outline-variant/20 flex items-center justify-between bg-surface-container-low">
                                            <h3 className="text-xs font-bold uppercase tracking-wider text-primary">Notifications</h3>
                                            <span className="text-[10px] text-on-surface-variant">{notifications.length} total</span>
                                        </div>

                                        <div className="max-h-72 overflow-y-auto divide-y divide-outline-variant/10">
                                            {notifications.length === 0 ? (
                                                <div className="p-6 text-center text-xs text-on-surface-variant italic">
                                                    No new notifications
                                                </div>
                                            ) : (
                                                notifications.map((n) => (
                                                    <div
                                                        key={n.id}
                                                        onClick={() => {
                                                            setIsOpen(false);
                                                            if (n.link) navigate(n.link);
                                                        }}
                                                        className={`p-3 text-xs hover:bg-surface-container transition-colors cursor-pointer ${!n.read ? 'bg-primary/5' : ''}`}
                                                    >
                                                        <div className="font-bold text-on-surface mb-0.5">{n.title}</div>
                                                        <div className="text-on-surface-variant text-[11px] line-clamp-2">{n.message}</div>
                                                    </div>
                                                ))
                                            )}
                                        </div>
                                    </div>
                                )}
                            </div>
                        )}

                        {isAuthenticated && (
                            <button onClick={handleLogout} className="hidden md:block py-2 px-4 bg-outline/10 text-outline rounded-full font-label-sm font-bold hover:bg-error/10 hover:text-error transition-all cursor-pointer">
                                Logout
                            </button>
                        )}
                    </div>
                </div>
            </header>

            {/* MOBILE BOTTOM NAVBAR */}
            <nav className="fixed bottom-0 left-0 w-full md:hidden bg-surface/80 backdrop-blur-xl shadow-[0px_-4px_24px_rgba(5,139,3,0.08)] z-50 rounded-t-xl overflow-x-auto hide-scrollbar">
                <div className="flex justify-around items-center px-2 py-3 pb-safe min-w-max mx-auto gap-2">
                    {/* Mobile buttons */}
                </div>
            </nav>
        </>
    );
}