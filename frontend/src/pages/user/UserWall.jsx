import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { io } from 'socket.io-client';
import Navbar from '../../components/Navbar';
import { API_ENDPOINTS, BACKEND_URL } from '../../config/api';

export default function UserWall() {
    const navigate = useNavigate();
    const token = localStorage.getItem('token');
    const [error, setError] = useState(null);

    // --- State Variables ---
    const [posts, setPosts] = useState([]);
    const [loadingFeed, setLoadingFeed] = useState(true);
    const [userRole, setUserRole] = useState('user');
    const [currentUserId, setCurrentUserId] = useState(null);

    // Custom Notification State for Crisis Alerts
    const [notification, setNotification] = useState(null);

    // Support Session State
    const [sessionStatus, setSessionStatus] = useState('idle'); // idle | loading | pending | accepted
    const [activeSessionId, setActiveSessionId] = useState(null);

    // Composer Modal State
    const [isComposerOpen, setIsComposerOpen] = useState(false);
    const [activeLang, setActiveLang] = useState('en');
    const [postText, setPostText] = useState('');
    const [previewUsername, setPreviewUsername] = useState('Loading...');

    // Inline Coach Comment State
    const [commentInputs, setCommentInputs] = useState({});

    // --- Parse User Token Data ---
    useEffect(() => {
        if (token) {
            try {
                const base64Url = token.split('.')[1];
                const parsedToken = JSON.parse(atob(base64Url));
                setUserRole(parsedToken.role || 'user');
                setCurrentUserId(parsedToken.id || parsedToken.userId || parsedToken.user_id || null);
            } catch (e) {
                console.error("Failed parsing user data from token:", e);
            }
        }
    }, [token]);

    // --- Initialize WebSockets for Live Help Sessions ---
    useEffect(() => {
        if (!token || !currentUserId) return;

        const socket = io(BACKEND_URL, {
            transports: ['websocket'],
            upgrade: false,
            auth: { token: localStorage.getItem('token') }
        });

        socket.on(`session_accepted_${currentUserId}`, (data) => {
            setSessionStatus('accepted');
            setActiveSessionId(data.sessionId);
        });

        return () => {
            socket.disconnect();
        };
    }, [token, currentUserId]);

    // --- Fetch Feed ---
    useEffect(() => {
        fetchFeed();
    }, []);

    const fetchFeed = async () => {
        try {
            setLoadingFeed(true);
            const response = await fetch(API_ENDPOINTS.POSTS.GET_FEED, {
                method: 'GET',
                headers: {
                    'Authorization': token ? `Bearer ${token}` : '',
                    'ngrok-skip-browser-warning': 'true'
                }
            });

            if (!response.ok) {
                const errorData = await response.json().catch(() => ({}));
                const errorMessage = errorData.error || errorData.message || `Error ${response.status}`;
                throw new Error(errorMessage);
            }

            const data = await response.json();
            const sortedPosts = data.sort((a, b) => new Date(b.created_at || b.createdAt || 0) - new Date(a.created_at || a.createdAt || 0));
            setPosts(sortedPosts);
        } catch (error) {
            console.error("Error building timeline:", error);
            setError(error.message);
        } finally {
            setLoadingFeed(false);
        }
    };

    // --- Start Support Session ---
    const startSupportSession = async () => {
        if (!token) {
            alert("Your authentication session has expired. Please log in to request real-time support.");
            return;
        }

        const contextMessage = prompt("Briefly share what's on your mind (or leave empty):") || "User requested an open support session.";
        setSessionStatus('loading');

        try {
            const response = await fetch(API_ENDPOINTS.SESSIONS.CREATE, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ context_message: contextMessage })
            });

            if (!response.ok) {
                const errorDetails = await response.json();
                throw new Error(errorDetails.error || "Failed to post session request.");
            }

            setSessionStatus('pending');
        } catch (err) {
            console.error("Session request failed:", err);
            alert(`Could not start support session: ${err.message}`);
            setSessionStatus('idle');
        }
    };

    // --- Composer Modal ---
    const openComposer = async () => {
        setIsComposerOpen(true);
        setPreviewUsername('Generating anonymous identity...');
        try {
            const response = await fetch(API_ENDPOINTS.POSTS.PREVIEW_USERNAME, {
                method: 'GET',
                headers: {
                    'Authorization': token ? `Bearer ${token}` : '',
                    'ngrok-skip-browser-warning': 'true'
                }
            });
            if (response.ok) {
                const data = await response.json();
                setPreviewUsername(data.display_name);
            } else {
                setPreviewUsername('AnonymousUser#00');
            }
        } catch (error) {
            setPreviewUsername('AnonymousUser#00');
        }
    };

    const handlePostSubmit = async () => {
        if (!postText.trim()) return;

        try {
            const response = await fetch(API_ENDPOINTS.POSTS.CREATE, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': token ? `Bearer ${token}` : '',
                    'ngrok-skip-browser-warning': 'true'
                },
                body: JSON.stringify({
                    content: postText,
                    language: activeLang,
                    emotion: 'REFLECTION',
                    display_name: previewUsername
                })
            });

            if (response.status === 403) {
                setNotification({
                    title: "Support Alert",
                    message: "Your post has been kept private. We hear you, and you are not alone. Let's connect you with a supportive space right now.\n\niCall (9152987821)\nVandrevala Foundation (1860-2662-345)",
                    type: "warning"
                });
                setIsComposerOpen(false);
                setPostText('');
                return;
            }

            if (!response.ok) {
                const errData = await response.json().catch(() => ({}));
                throw new Error(errData.error || "Failed to post expression.");
            }

            setPostText('');
            setIsComposerOpen(false);
            fetchFeed();
        } catch (error) {
            console.error("Error submitting expression:", error);
            setError(error.message || "Could not submit your expression. Please try again.");
        }
    };

    // --- Reactions ---
    const toggleReaction = async (postId, reactionType) => {
        if (!token) {
            alert("Please log in to react to expressions.");
            return;
        }

        const updatedPosts = posts.map(post => {
            if (post.id !== postId) return post;
            let reactions = Array.isArray(post.reactions) ? [...post.reactions] : [];
            const existingReactionIdx = reactions.findIndex(r => r.reaction_type === reactionType && (r.user_id === currentUserId || r.userHasReacted));

            if (existingReactionIdx > -1) {
                const target = reactions[existingReactionIdx];
                if (Number(target.count) > 1) {
                    reactions[existingReactionIdx] = { ...target, count: Number(target.count) - 1, userHasReacted: false };
                } else {
                    reactions.splice(existingReactionIdx, 1);
                }
            } else {
                reactions.push({ reaction_type: reactionType, count: 1, userHasReacted: true, user_id: currentUserId });
            }

            return { ...post, reactions };
        });
        setPosts(updatedPosts);

        try {
            await fetch(API_ENDPOINTS.REACTIONS.TOGGLE, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify({ post_id: postId, reaction_type: reactionType })
            });

            const syncResponse = await fetch(API_ENDPOINTS.REACTIONS.GET_BY_POST(postId), {
                method: 'GET',
                headers: { 'Authorization': `Bearer ${token}`, 'ngrok-skip-browser-warning': 'true' }
            });

            if (syncResponse.ok) {
                const freshReactions = await syncResponse.json();
                setPosts(prev => prev.map(p => p.id === postId ? { ...p, reactions: freshReactions } : p));
            }
        } catch (err) {
            console.error("Failed persisting interaction data event:", err);
            fetchFeed();
        }
    };

    const handleCommentChange = (postId, val) => {
        setCommentInputs(prev => ({ ...prev, [postId]: val }));
    };

    const submitCoachComment = async (postId) => {
        const text = commentInputs[postId]?.trim();
        if (!text) return;

        try {
            const response = await fetch(API_ENDPOINTS.POSTS.ADD_COMMENT(postId), {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`,
                    'ngrok-skip-browser-warning': 'true'
                },
                body: JSON.stringify({ content: text })
            });

            if (response.ok) {
                const newComment = await response.json();
                setCommentInputs(prev => ({ ...prev, [postId]: '' }));

                setPosts(prev => prev.map(post => {
                    if (post.id !== postId) return post;
                    const existingComments = Array.isArray(post.comments) ? post.comments : [];
                    return { ...post, comments: [...existingComments, newComment] };
                }));
            }
        } catch (error) {
            console.error("Failed executing comment submission:", error);
        }
    };

    const getReactionDetails = (post, type) => {
        let count = 0;
        let reacted = false;
        if (post.reactions && Array.isArray(post.reactions)) {
            post.reactions.forEach(r => {
                if (r.reaction_type === type || r.type === type) {
                    count += typeof r.count !== 'undefined' ? Number(r.count) : 1;
                    if (currentUserId && (r.user_id === currentUserId || r.userHasReacted === true)) {
                        reacted = true;
                    }
                }
            });
        }
        return { count, reacted };
    };

    return (
        <div className="bg-background text-on-surface font-body-md min-h-screen pb-32 selection:bg-emerald-200 selection:text-emerald-950">
            <Navbar />

            <main className="pt-24 px-4 sm:px-6 max-w-[700px] mx-auto space-y-6">
                {error && (
                    <div className="p-4 bg-red-500/10 border border-red-500/20 text-red-700 rounded-2xl text-xs font-semibold text-center backdrop-blur-md">
                        {error}
                    </div>
                )}

                {/* Modern Support Action Card */}
                <section id="support-action-container" className="w-full">
                    {sessionStatus === 'idle' && (
                        <div className="p-5 bg-surface-container-low/70 backdrop-blur-xl border border-outline-variant/30 rounded-3xl flex flex-col sm:flex-row items-center justify-between gap-4 shadow-sm hover:shadow-md transition-all">
                            <div className="flex items-center gap-3">
                                <div className="w-10 h-10 rounded-2xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
                                    <span className="material-symbols-outlined text-xl">support_agent</span>
                                </div>
                                <p className="text-xs sm:text-sm text-on-surface-variant font-medium leading-snug">Need real-time immediate human guidance?</p>
                            </div>
                            <button
                                onClick={startSupportSession}
                                className="w-full sm:w-auto bg-primary text-on-primary hover:brightness-105 text-xs font-bold px-6 py-3 rounded-full transition-all shadow-md active:scale-95 cursor-pointer whitespace-nowrap"
                            >
                                Connect Specialist
                            </button>
                        </div>
                    )}

                    {sessionStatus === 'loading' && (
                        <div className="p-5 bg-amber-500/10 backdrop-blur-md rounded-2xl border border-amber-500/20 text-center shadow-xs">
                            <p className="font-bold text-xs text-amber-800 animate-pulse">Initializing security verification tokens...</p>
                        </div>
                    )}

                    {sessionStatus === 'pending' && (
                        <div className="p-6 bg-amber-500/10 backdrop-blur-md text-amber-900 rounded-3xl border border-amber-500/20 text-center shadow-xs">
                            <div className="flex items-center justify-center gap-2">
                                <span className="animate-spin h-4 w-4 border-2 border-amber-600 border-t-transparent rounded-full"></span>
                                <p className="font-bold text-xs text-amber-900">Request broadcasted to active specialists.</p>
                            </div>
                            <p className="text-[11px] text-amber-700 mt-1">Please keep this space open while a coach connects.</p>
                        </div>
                    )}

                    {sessionStatus === 'accepted' && (
                        <div className="p-6 bg-emerald-500/15 backdrop-blur-md text-emerald-950 rounded-3xl border border-emerald-500/30 text-center shadow-md animate-in fade-in">
                            <p className="font-extrabold text-sm text-emerald-900">Connection Established!</p>
                            <p className="text-xs text-emerald-800 mt-1">A specialist has accepted your guidance session.</p>
                            <button
                                onClick={() => navigate('/chat', { state: { sessionId: activeSessionId } })}
                                className="mt-4 inline-flex items-center gap-2 bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs px-6 py-3 rounded-full transition-all shadow-md active:scale-95 cursor-pointer"
                            >
                                <span>Join Session Now</span>
                                <span className="material-symbols-outlined text-sm">arrow_forward</span>
                            </button>
                        </div>
                    )}
                </section>

                {/* Posts Timeline */}
                <div id="posts-feed-container" className="space-y-5">
                    {loadingFeed ? (
                        <div className="text-center py-20">
                            <div className="animate-spin inline-block w-8 h-8 border-[3px] border-primary border-t-transparent rounded-full"></div>
                        </div>
                    ) : posts.length === 0 ? (
                        <div className="text-center bg-surface-container-lowest/50 border border-outline-variant/20 rounded-3xl py-16 px-6">
                            <span className="material-symbols-outlined text-4xl text-outline-variant mb-2">forum</span>
                            <p className="text-on-surface-variant/60 text-xs italic">The wall is completely silent. Be the first to express.</p>
                        </div>
                    ) : (
                        posts.map((post) => {
                            const hr = getReactionDetails(post, 'HEAR_YOU');
                            const na = getReactionDetails(post, 'NOT_ALONE');
                            const st = getReactionDetails(post, 'STRENGTH');
                            const wp = getReactionDetails(post, 'WILL_PASS');

                            return (
                                <article
                                    key={post.id}
                                    className="bg-surface-container-lowest/80 backdrop-blur-md border border-outline-variant/25 rounded-3xl p-6 shadow-sm hover:shadow-md transition-all duration-300"
                                >
                                    <div className="flex justify-between items-center mb-4">
                                        <div className="flex items-center gap-3">
                                            <div className="w-9 h-9 rounded-2xl bg-surface-variant text-on-surface-variant flex items-center justify-center font-bold text-xs uppercase shadow-xs">
                                                {(post.display_name || 'A')[0]}
                                            </div>
                                            <div>
                                                <span className="font-semibold text-xs text-on-surface block leading-tight">{post.display_name || 'Anonymous'}</span>
                                                <span className="text-[10px] text-on-surface-variant/60">
                                                    {post.created_at ? new Date(post.created_at).toLocaleDateString([], { month: 'short', day: 'numeric' }) : 'Just now'}
                                                </span>
                                            </div>
                                        </div>
                                        <span className="bg-surface-variant text-on-surface-variant text-[10px] font-bold px-3 py-1 rounded-full uppercase tracking-wider">
                                            {post.emotion || 'Reflection'}
                                        </span>
                                    </div>

                                    <p className="text-on-surface text-sm sm:text-base leading-relaxed mb-6 font-serif italic">
                                        "{post.content}"
                                    </p>

                                    {/* Glass Interaction Chips */}
                                    <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-outline-variant/20">
                                        <button
                                            onClick={() => toggleReaction(post.id, 'HEAR_YOU')}
                                            className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all active:scale-95 cursor-pointer ${hr.reacted ? 'bg-primary text-on-primary shadow-xs' : 'bg-surface-variant/60 text-on-surface-variant hover:bg-surface-variant'
                                                }`}
                                        >
                                            <span className="material-symbols-outlined text-base" style={{ fontVariationSettings: `'FILL' ${hr.reacted ? '1' : '0'}` }}>sentiment_satisfied</span>
                                            <span>Hear You ({hr.count})</span>
                                        </button>

                                        <button
                                            onClick={() => toggleReaction(post.id, 'NOT_ALONE')}
                                            className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all active:scale-95 cursor-pointer ${na.reacted ? 'bg-primary text-on-primary shadow-xs' : 'bg-surface-variant/60 text-on-surface-variant hover:bg-surface-variant'
                                                }`}
                                        >
                                            <span className="material-symbols-outlined text-base" style={{ fontVariationSettings: `'FILL' ${na.reacted ? '1' : '0'}` }}>favorite</span>
                                            <span>Not Alone ({na.count})</span>
                                        </button>

                                        <button
                                            onClick={() => toggleReaction(post.id, 'STRENGTH')}
                                            className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all active:scale-95 cursor-pointer ${st.reacted ? 'bg-primary text-on-primary shadow-xs' : 'bg-surface-variant/60 text-on-surface-variant hover:bg-surface-variant'
                                                }`}
                                        >
                                            <span className="material-symbols-outlined text-base" style={{ fontVariationSettings: `'FILL' ${st.reacted ? '1' : '0'}` }}>fitness_center</span>
                                            <span>Strength ({st.count})</span>
                                        </button>

                                        <button
                                            onClick={() => toggleReaction(post.id, 'WILL_PASS')}
                                            className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all active:scale-95 cursor-pointer ${wp.reacted ? 'bg-primary text-on-primary shadow-xs' : 'bg-surface-variant/60 text-on-surface-variant hover:bg-surface-variant'
                                                }`}
                                        >
                                            <span className="material-symbols-outlined text-base" style={{ fontVariationSettings: `'FILL' ${wp.reacted ? '1' : '0'}` }}>air</span>
                                            <span>Will Pass ({wp.count})</span>
                                        </button>
                                    </div>

                                    {/* Coach Guidance Thread */}
                                    {((post.comments && post.comments.length > 0) || userRole === 'coach') && (
                                        <div className="mt-5 pt-4 border-t border-outline-variant/20">
                                            <h4 className="text-[10px] font-bold text-on-surface-variant/60 uppercase tracking-widest mb-3 flex items-center gap-1">
                                                <span className="material-symbols-outlined text-xs">forum</span> Guidance Thread
                                            </h4>

                                            <div className="space-y-2.5">
                                                {post.comments?.map((comment, index) => (
                                                    <div key={index} className="bg-primary/10 p-4 rounded-2xl border border-primary/15">
                                                        <div className="flex justify-between items-center mb-1">
                                                            <span className="text-xs font-bold text-primary flex items-center gap-1">
                                                                <span className="material-symbols-outlined text-xs" style={{ fontVariationSettings: "'FILL' 1" }}>verified</span>
                                                                Coach {comment.user?.coach_profile?.name || 'Verified Professional'}
                                                            </span>
                                                            <span className="text-[10px] text-on-surface-variant/60">
                                                                {comment.created_at ? new Date(comment.created_at).toLocaleDateString() : 'Just now'}
                                                            </span>
                                                        </div>
                                                        <p className="text-xs text-on-surface/90 leading-relaxed pl-0.5">{comment.content}</p>
                                                    </div>
                                                ))}
                                            </div>

                                            {userRole === 'coach' && (
                                                <div className="mt-3 flex gap-2">
                                                    <input
                                                        type="text"
                                                        value={commentInputs[post.id] || ''}
                                                        onChange={(e) => handleCommentChange(post.id, e.target.value)}
                                                        placeholder="Write guidance..."
                                                        className="w-full text-xs rounded-xl border border-outline-variant/30 bg-surface-container-lowest px-4 py-2 text-on-surface focus:ring-2 focus:ring-primary/40 outline-none"
                                                    />
                                                    <button
                                                        onClick={() => submitCoachComment(post.id)}
                                                        className="bg-primary text-on-primary hover:brightness-105 font-bold px-4 py-2 rounded-xl text-xs flex items-center justify-center transition-all cursor-pointer shadow-xs"
                                                    >
                                                        <span className="material-symbols-outlined text-sm">send</span>
                                                    </button>
                                                </div>
                                            )}
                                        </div>
                                    )}
                                </article>
                            );
                        })
                    )}
                </div>
            </main>

            {/* 🌟 FIX: Floating Action Button updated to sit above mobile navbar */}
            <button
                onClick={openComposer}
                className="fixed bottom-24 md:bottom-8 right-6 md:right-10 w-14 h-14 rounded-full bg-primary text-on-primary shadow-2xl flex items-center justify-center active:scale-90 hover:scale-105 transition-all z-[60] cursor-pointer"
            >
                <span className="material-symbols-outlined text-2xl">edit</span>
            </button>

            {/* Crisis Alert Modal */}
            {notification && (
                <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/50 backdrop-blur-md p-4">
                    <div className="bg-surface p-6 sm:p-8 rounded-3xl shadow-2xl w-full max-w-sm text-center border border-outline-variant/30 flex flex-col items-center">
                        <div className="w-12 h-12 rounded-2xl bg-error/10 text-error flex items-center justify-center mb-3">
                            <span className="material-symbols-outlined text-2xl">warning</span>
                        </div>
                        <h3 className="font-bold text-base text-on-surface mb-2">{notification.title}</h3>
                        <p className="text-xs text-on-surface-variant mb-6 leading-relaxed whitespace-pre-line text-center">
                            {notification.message}
                        </p>
                        <button
                            onClick={() => setNotification(null)}
                            className="w-full bg-error text-white font-bold text-xs py-3.5 rounded-full cursor-pointer hover:brightness-105 transition-all active:scale-95 shadow-md"
                        >
                            Understood
                        </button>
                    </div>
                </div>
            )}

            {/* Composer Drawer */}
            <div className={`fixed inset-0 bg-black/40 backdrop-blur-sm z-[100] transition-all duration-300 flex flex-col justify-end ${isComposerOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'}`}>
                <div className={`w-full max-w-[700px] mx-auto bg-surface backdrop-blur-2xl rounded-t-3xl shadow-2xl relative overflow-hidden border-t border-outline-variant/30 transform transition-transform duration-300 p-6 sm:p-8 ${isComposerOpen ? 'translate-y-0' : 'translate-y-full'}`}>
                    <div className="w-10 h-1 bg-outline-variant/40 rounded-full mx-auto mb-6 cursor-pointer" onClick={() => setIsComposerOpen(false)}></div>
                    <div className="space-y-5">
                        <div className="flex items-center justify-between">
                            <h2 className="font-headline-md text-base sm:text-lg font-bold text-on-surface">New Expression</h2>
                            <div className="flex bg-surface-container-low p-1 rounded-full border border-outline-variant/30">
                                {['en', 'hi', 'gu'].map(lang => (
                                    <button
                                        key={lang}
                                        onClick={() => setActiveLang(lang)}
                                        className={`px-3 py-1 rounded-full text-[10px] font-bold uppercase transition-all cursor-pointer ${activeLang === lang ? 'bg-primary text-on-primary' : 'text-on-surface-variant hover:bg-surface-variant/50'
                                            }`}
                                    >
                                        {lang}
                                    </button>
                                ))}
                            </div>
                        </div>

                        <div className="relative">
                            <textarea
                                value={postText}
                                onChange={(e) => setPostText(e.target.value)}
                                maxLength={280}
                                className="w-full h-36 p-4 bg-surface-container-lowest border border-outline-variant/30 rounded-2xl text-xs sm:text-sm text-on-surface focus:ring-2 focus:ring-primary/40 outline-none resize-none leading-relaxed"
                                placeholder="Type your thoughts here... no judgment, just space."
                            ></textarea>
                            <div className="absolute bottom-3 right-3 text-[10px] font-medium text-on-surface-variant/60">
                                {postText.length} / 280
                            </div>
                        </div>

                        <div className="space-y-3">
                            <button
                                onClick={handlePostSubmit}
                                className="w-full py-3.5 bg-primary text-on-primary font-bold text-xs rounded-full shadow-lg hover:brightness-105 active:scale-95 transition-all flex items-center justify-center gap-2 cursor-pointer"
                            >
                                <span>Post Expression</span>
                                <span className="material-symbols-outlined text-sm">send</span>
                            </button>
                            <p className="text-center text-[11px] text-on-surface-variant">
                                Posting anonymously as <span className="font-bold text-secondary">{previewUsername}</span>
                            </p>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}