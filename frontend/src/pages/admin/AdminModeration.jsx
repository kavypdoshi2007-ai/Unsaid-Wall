import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import Navbar from '../../components/Navbar'; 
import { API_ENDPOINTS } from '../../config/api'; // Central endpoint configuration

export default function AdminModeration() {
    const navigate = useNavigate();
    const [flaggedPosts, setFlaggedPosts] = useState([]);
    const [loading, setLoading] = useState(true);

    // Filter states - defaulted to 'crisis' and 'hidden'
    const [flagLevelFilter, setFlagLevelFilter] = useState('crisis');
    const [visibilityFilter, setVisibilityFilter] = useState('hidden');
    const [toastMessage, setToastMessage] = useState(null);
    const [actionLog, setActionLog] = useState([]);

    const recordLog = (label, tone = 'primary') => {
        setActionLog(prev => [
            { id: Date.now(), label, tone, time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) },
            ...prev
        ]);
    };

    const showToast = (message) => {
        setToastMessage(message);
        setTimeout(() => setToastMessage(null), 3000); // Auto-close after 3 seconds
    };
    // Fetch database posts using Option 1 endpoint
    useEffect(() => {
        const fetchModerationQueue = async () => {
            const token = localStorage.getItem('token');
            try {
                const res = await fetch(API_ENDPOINTS.POSTS.GET_ALL_ADMIN, {
                    headers: {
                        'Authorization': `Bearer ${token}`,
                        'ngrok-skip-browser-warning': 'true'
                    }
                });

                if (res.ok) {
                    const allPosts = await res.json();
                    setFlaggedPosts(allPosts);
                }
            } catch (error) {
                console.error("Error fetching admin moderation posts:", error);
            } finally {
                setLoading(false);
            }
        };

        fetchModerationQueue();
    }, []);

    // Resolves primary account display name (User.display_name_pool[0])
    const resolveMainAccountName = (item) => {
        if (!item) return 'Anonymous User';

        // 1. Check nested User object for display_name_pool (Prisma User relation)
        if (item.user && Array.isArray(item.user.display_name_pool) && item.user.display_name_pool.length > 0) {
            return item.user.display_name_pool[0];
        }

        // 2. Check top-level item if display_name_pool was spread directly
        if (Array.isArray(item.display_name_pool) && item.display_name_pool.length > 0) {
            return item.display_name_pool[0];
        }

        // 3. Fallback to User ID format
        const userId = item.user_id || item.userId || (item.user && (item.user.id || item.user._id));
        if (userId) {
            return `User_${String(userId).slice(-4)}`;
        }

        return 'Account User';
    };

    // Resolves the post-specific alias (Post.display_name in Prisma schema)
    const resolvePostAlias = (item) => {
        if (!item) return 'Anonymous';
        return item.display_name || item.alias || item.post_as || 'Anonymous';
    };

    // Filter logic based on selected flag_level, visibility, and reviewed status
    const filteredPosts = useMemo(() => {
        return flaggedPosts.filter(post => {
            // Hide reviewed posts from the moderation queue
            if (post.is_reviewed) return false;

            // Flag level filtering
            const matchesFlagLevel = flagLevelFilter === 'all' || 
                (post.flag_level && String(post.flag_level).toLowerCase() === flagLevelFilter.toLowerCase());

            // Visibility filtering (hidden vs public)
            const isHidden = Boolean(post.is_hidden);
            let matchesVisibility = true;
            if (visibilityFilter === 'hidden') {
                matchesVisibility = isHidden === true;
            } else if (visibilityFilter === 'public') {
                matchesVisibility = isHidden === false;
            }

            return matchesFlagLevel && matchesVisibility;
        });
    }, [flaggedPosts, flagLevelFilter, visibilityFilter]);

    // Toggle Visibility (Hide / Unhide) via backend endpoint
    const handleToggleVisibility = async (postId, currentHiddenStatus) => {
        const token = localStorage.getItem('token');
        const nextHiddenState = !currentHiddenStatus;

        try {
            const res = await fetch(API_ENDPOINTS.POSTS.MODERATE(postId), {
                method: 'PATCH',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`,
                    'ngrok-skip-browser-warning': 'true'
                },
                body: JSON.stringify({ is_hidden: nextHiddenState })
            });

            if (res.ok) {
                // Optimistically update the UI state to show updated visibility status
                setFlaggedPosts(prev =>
                    prev.map(post => {
                        if ((post.id || post._id) === postId) {
                            return { ...post, is_hidden: nextHiddenState };
                        }
                        return post;
                    })
                );
                recordLog(`${nextHiddenState ? 'Hid' : 'Unhid'} post #${String(postId).slice(-6)}`, nextHiddenState ? 'error' : 'tertiary');
                showToast(`Post visibility updated to ${nextHiddenState ? 'hidden' : 'public'} successfully!`);
            } else {
                const errData = await res.json();
                alert(errData.error || "Failed to update post visibility.");
            }
        } catch (error) {
            console.error("Error updating visibility:", error);
            alert("Network error updating post visibility.");
        }
    };

const handleKeepPost = async (postId) => {
    const token = localStorage.getItem('token');

    if (!postId) {
        alert("Unable to determine post ID.");
        return;
    }

    try {
        const res = await fetch(API_ENDPOINTS.POSTS.MODERATE(postId), {
            method: 'PATCH',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`,
                'ngrok-skip-browser-warning': 'true'
            },
            body: JSON.stringify({ 
                is_reviewed: true
            })
        });

        if (res.ok) {
            setFlaggedPosts(prev => prev.filter(item => (item.id || item._id) !== postId));
            recordLog(`Reviewed & kept post #${String(postId).slice(-6)}`, 'primary');
            showToast("Post marked as reviewed and kept!");
        } else {
            const errData = await res.json().catch(() => ({}));
            alert(errData.error || `Failed to update post (Status: ${res.status})`);
        }
    } catch (error) {
        console.error("Error marking post as kept:", error);
        alert("Network error updating post status.");
    }
};

const handleBanUser = async (userId, postId) => {
    if (!userId) {
        alert("User ID unavailable for this post.");
        return;
    }
    if (!window.confirm("Are you sure you want to ban this user?")) return;

    const token = localStorage.getItem('token');
    try {
        const res = await fetch(API_ENDPOINTS.USERS.BAN(userId), {
            method: 'PATCH',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`,
                'ngrok-skip-browser-warning': 'true'
            },
            body: JSON.stringify({ is_banned: true })
        });

        const data = await res.json().catch(() => ({}));
        if (res.ok) {
            recordLog(`Banned user #${String(userId).slice(-6)} (post #${String(postId).slice(-6)})`, 'error');
            showToast(data.message || "User has been banned.");
        } else {
            alert(data.error || "Failed to ban user.");
        }
    } catch (error) {
        console.error("Error banning user:", error);
        alert("Network error banning user.");
    }
};

const handleAction = (post, action) => {
    const postId = typeof post === 'string' ? post : (post.id || post._id);
    if (action === 'Kept') {
        handleKeepPost(postId);
        return;
    }
    if (action === 'Banned') {
        const userId = post?.user_id || post?.userId || post?.user?.id;
        handleBanUser(userId, postId);
    }
};

    return (
        <div className="bg-background text-on-surface min-h-screen antialiased overflow-x-hidden">
            <Navbar />

            <main className="pt-28 px-6 md:px-12 pb-24 max-w-[1440px] mx-auto">
                <header className="flex flex-col md:flex-row md:items-end justify-between mb-8 gap-4">
                    <div>
                        {/* Toast Notification Pop-up */}
                        {toastMessage && (
                            <div className="fixed bottom-6 right-6 z-50 bg-primary text-on-primary px-5 py-3 rounded-xl shadow-lg border border-outline-variant/30 flex items-center gap-2 animate-bounce">
                                <span className="material-symbols-outlined text-[20px]">check_circle</span>
                                <span className="font-bold text-sm">{toastMessage}</span>
                            </div>
                        )}
                        <h1 className="font-display-lg text-display-lg text-on-surface mb-2 text-primary">Post Moderation Queue</h1>
                        <p className="font-body-md text-body-md text-on-surface-variant max-w-2xl">
                            Review flagged content to ensure the "Unsaid Wall" remains a safe, garden-like space for healing and quiet strength.
                        </p>
                    </div>
                    
                    <div className="flex flex-wrap items-center gap-2">
                        {/* Flag Level Filter Controls */}
                        <div className="flex items-center gap-1 bg-surface-variant/40 px-3 py-1.5 rounded-full border border-outline-variant/30 text-xs">
                            <span className="material-symbols-outlined text-[16px] text-on-surface-variant">filter_alt</span>
                            <span className="font-bold text-on-surface-variant mr-1">Flag:</span>
                            <select 
                                value={flagLevelFilter} 
                                onChange={(e) => setFlagLevelFilter(e.target.value)}
                                className="bg-transparent text-on-surface font-semibold focus:outline-none cursor-pointer"
                            >
                                <option value="all" className="bg-background text-on-surface">All Levels</option>
                                <option value="safe" className="bg-background text-on-surface">Safe</option>
                                <option value="concerning" className="bg-background text-on-surface">Concerning</option>
                                <option value="crisis" className="bg-background text-on-surface">Crisis</option>
                            </select>
                        </div>

                        {/* Visibility Filter Controls */}
                        <div className="flex items-center gap-1 bg-surface-variant/40 px-3 py-1.5 rounded-full border border-outline-variant/30 text-xs">
                            <span className="material-symbols-outlined text-[16px] text-on-surface-variant">visibility</span>
                            <span className="font-bold text-on-surface-variant mr-1">Status:</span>
                            <select 
                                value={visibilityFilter} 
                                onChange={(e) => setVisibilityFilter(e.target.value)}
                                className="bg-transparent text-on-surface font-semibold focus:outline-none cursor-pointer"
                            >
                                <option value="all" className="bg-background text-on-surface">All Statuses</option>
                                <option value="public" className="bg-background text-on-surface">Public</option>
                                <option value="hidden" className="bg-background text-on-surface">Hidden</option>
                            </select>
                        </div>

                        <span className="bg-primary-container text-on-primary-container px-4 py-2 rounded-full font-bold text-sm flex items-center gap-2">
                            <span className="material-symbols-outlined text-[18px]">pending_actions</span>
                            {filteredPosts.length} Displayed
                        </span>
                    </div>
                </header>

                <div className="grid grid-cols-1 xl:grid-cols-12 gap-8">
                    <div className="xl:col-span-8 space-y-4">
                        {loading ? (
                            <div className="glass-card rounded-xl p-8 border border-outline-variant/30 text-center animate-pulse text-on-surface-variant">
                                Loading moderation queue from database...
                            </div>
                        ) : filteredPosts.length > 0 ? (
                            filteredPosts.map(post => {
                                // 1. Primary Account Name (User.display_name_pool[0])
                                const mainAccountName = resolveMainAccountName(post);
                                // 2. Post-specific Display Alias (Post.display_name)
                                const postAlias = resolvePostAlias(post);

                                const isHidden = post.is_hidden;
                                const userId = post.user_id || post.userId || (post.user && (post.user.id || post.user._id));

                                return (
                                    <div key={post.id || post._id} className="glass-card rounded-xl p-6 border border-outline-variant/30 shadow-sm transition-all hover:shadow-md">
                                        <div className="flex justify-between items-start mb-4">
                                            <div>
                                                {/* Primary User Display Name + Post Alias Name */}
                                                <div className="flex flex-wrap items-center gap-2">
                                                    <h3 
                                                        onClick={() => userId && navigate(`/admin/users/${userId}`)}
                                                        className={`font-bold text-lg text-on-surface ${userId ? 'hover:text-primary hover:underline cursor-pointer transition-colors' : ''}`}
                                                        title={userId ? "View user profile" : "User ID unavailable"}
                                                    >
                                                        {mainAccountName}
                                                    </h3>

                                                    <span className="text-xs text-on-surface-variant bg-surface-variant/60 border border-outline-variant/30 px-2.5 py-0.5 rounded-md italic">
                                                        Posted as: "{postAlias}"
                                                    </span>
                                                </div>

                                                <div className="flex items-center gap-2 mt-2">
                                                    <span className="text-[10px] uppercase font-bold bg-error-container text-on-error-container px-2 py-0.5 rounded-full flex items-center gap-1">
                                                        <span className="material-symbols-outlined text-[12px]">flag</span>
                                                        {post.flag_level || 'Flagged'}
                                                    </span>
                                                    <span className="text-[11px] text-on-surface-variant bg-surface-variant/50 px-2 py-0.5 rounded-full">
                                                        Emotion: {post.emotion || 'Unknown'}
                                                    </span>
                                                    {/* Status badge */}
                                                    {isHidden ? (
                                                        <span className="text-[10px] uppercase font-bold bg-surface-variant text-on-surface-variant px-2 py-0.5 rounded-full flex items-center gap-1">
                                                            <span className="material-symbols-outlined text-[12px]">visibility_off</span> Hidden
                                                        </span>
                                                    ) : (
                                                        <span className="text-[10px] uppercase font-bold bg-tertiary-container text-on-tertiary-container px-2 py-0.5 rounded-full flex items-center gap-1">
                                                            <span className="material-symbols-outlined text-[12px]">visibility</span> Public
                                                        </span>
                                                    )}
                                                </div>
                                            </div>
                                            <span className="text-xs text-on-surface-variant">
                                                {post.created_at ? new Date(post.created_at).toLocaleDateString() : 'Recent'}
                                            </span>
                                        </div>

                                        <p className="italic mb-6 border-l-4 border-primary/40 pl-4 text-on-surface leading-relaxed">
                                            "{post.content || post.text}"
                                        </p>

                                        <div className="flex flex-wrap gap-3 border-t border-outline-variant/10 pt-4">
                                            {/* Dynamic Hide / Unhide Toggle Button */}
                                            {isHidden ? (
                                                <button
                                                    onClick={() => handleToggleVisibility(post.id || post._id, true)}
                                                    className="px-6 py-2 rounded-full border border-tertiary text-tertiary text-sm font-bold hover:bg-tertiary hover:text-white transition-all cursor-pointer flex items-center gap-1"
                                                >
                                                    <span className="material-symbols-outlined text-[18px]">visibility</span> Unhide
                                                </button>
                                            ) : (
                                                <button
                                                    onClick={() => handleToggleVisibility(post.id || post._id, false)}
                                                    className="px-6 py-2 rounded-full border border-error text-error text-sm font-bold hover:bg-error hover:text-white transition-all cursor-pointer flex items-center gap-1"
                                                >
                                                    <span className="material-symbols-outlined text-[18px]">visibility_off</span> Hide
                                                </button>
                                            )}

                                            <button
                                                onClick={() => handleAction(post, 'Kept')}
                                                className="px-6 py-2 rounded-full bg-primary text-on-primary text-sm font-bold hover:bg-primary-dim transition-all cursor-pointer flex items-center gap-1"
                                            >
                                                <span className="material-symbols-outlined text-[18px]">check_circle</span> Keep
                                            </button>
                                            {userId && (
                                                <button
                                                    onClick={() => navigate(`/admin/users/${userId}`)}
                                                    className="px-6 py-2 rounded-full border border-secondary text-secondary text-sm font-bold hover:bg-secondary hover:text-white transition-all cursor-pointer flex items-center gap-1"
                                                >
                                                    <span className="material-symbols-outlined text-[18px]">person</span> View User
                                                </button>
                                            )}
                                            <button
                                                onClick={() => handleAction(post, 'Banned')}
                                                className="px-6 py-2 rounded-full border border-error text-error text-sm font-bold hover:bg-error hover:text-white transition-colors cursor-pointer flex items-center gap-1"
                                                title="Ban User"
                                            >
                                                <span className="material-symbols-outlined text-[18px]">block</span> Block
                                            </button>
                                        </div>
                                    </div>
                                );
                            })
                        ) : (
                            <div className="glass-card rounded-xl p-12 border border-outline-variant/30 text-center text-on-surface-variant">
                                <span className="material-symbols-outlined text-5xl mb-3 text-primary/40 block">check_circle</span>
                                <p className="font-bold text-lg text-on-surface">Queue is clear</p>
                                <p>No posts match the current filter criteria.</p>
                            </div>
                        )}
                    </div>

                    {/* Sidebar: Queue Health & Action Log */}
                    <aside className="xl:col-span-4 space-y-6">

                        {/* Queue Health Stats */}
                        <div className="glass-card rounded-xl p-6 border border-outline-variant/30 shadow-sm">
                            <h2 className="font-headline-md text-headline-md text-secondary mb-4 flex items-center gap-2">
                                <span className="material-symbols-outlined">health_and_safety</span>
                                Queue Summary
                            </h2>
                            <div className="grid grid-cols-2 gap-4">
                                <div className="p-4 rounded-xl bg-surface-container-low text-center">
                                    <div className="text-2xl font-bold text-on-surface">{flaggedPosts.filter(p => !p.is_reviewed).length}</div>
                                    <div className="text-[10px] uppercase font-bold text-on-surface-variant">Pending Review</div>
                                </div>
                                <div className="p-4 rounded-xl bg-error/10 text-center">
                                    <div className="text-2xl font-bold text-error">{flaggedPosts.filter(p => !p.is_reviewed && p.flag_level === 'crisis').length}</div>
                                    <div className="text-[10px] uppercase font-bold text-error">Crisis Level</div>
                                </div>
                                <div className="p-4 rounded-xl bg-surface-container-low text-center">
                                    <div className="text-2xl font-bold text-secondary">{flaggedPosts.filter(p => !p.is_reviewed && p.is_hidden).length}</div>
                                    <div className="text-[10px] uppercase font-bold text-on-surface-variant">Currently Hidden</div>
                                </div>
                                <div className="p-4 rounded-xl bg-surface-container-low text-center">
                                    <div className="text-2xl font-bold text-primary">{filteredPosts.length}</div>
                                    <div className="text-[10px] uppercase font-bold text-on-surface-variant">Matching Filter</div>
                                </div>
                            </div>
                        </div>

                        {/* Session Action Log */}
                        <div className="glass-card rounded-xl p-6 border border-outline-variant/30 shadow-sm">
                            <h2 className="font-headline-md text-headline-md text-secondary mb-4 flex items-center gap-2">
                                <span className="material-symbols-outlined">history</span>
                                Session Action Log
                            </h2>
                            <div className="space-y-3 max-h-[300px] overflow-y-auto pr-2">
                                {actionLog.length === 0 ? (
                                    <p className="text-xs text-on-surface-variant italic">No moderation actions taken in this session yet.</p>
                                ) : actionLog.map(item => (
                                    <div key={item.id} className={`flex gap-3 text-sm border-l-2 pl-3 py-1 ${item.tone === 'error' ? 'border-error' : item.tone === 'tertiary' ? 'border-tertiary' : 'border-primary'}`}>
                                        <div className="flex-1">
                                            <p className="text-on-surface font-medium">{item.label}</p>
                                            <span className="text-[10px] text-on-surface-variant">{item.time}</span>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>

                        {/* Visual Atmosphere */}
                        <div className="relative h-40 rounded-xl overflow-hidden shadow-inner">
                            <img alt="Atmosphere" className="w-full h-full object-cover opacity-60" src="https://lh3.googleusercontent.com/aida-public/AB6AXuDfS5Tr7KpAtKhkS_0QokN347bdIQya6uT7du2WGpjsD-RJVU-y_TyK2WAaclnGo6bPDTqHJJqDMNcNiE9-l40LVLR7lgzs1ILF2BofHEzeM3PNHzaInTCOUCbvpR0CqgkkBir63QUttI-eJ1cjBR0XWQONkvt6OeXmWYr_M15IlbrMJ9DLUHW5guDwxKyRKRzPtxMBY5IgtWbdq6sUua0DEVa-9tKOE0MINJ-qXttYaV-apAuXibJQ9CSNW-CTALAtUv2_H-rFY9uV" />
                            <div className="absolute inset-0 bg-gradient-to-t from-background to-transparent"></div>
                            <div className="absolute bottom-4 left-4">
                                <p className="text-xs font-bold text-secondary uppercase tracking-widest">Environment Status</p>
                                <p className="text-lg font-display-lg text-on-surface">Garden Lush & Safe</p>
                            </div>
                        </div>

                    </aside>
                </div>
            </main>
        </div>
    );
}