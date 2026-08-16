import React, { useState, useEffect } from 'react';
import Navbar from '../../components/Navbar';
import { API_ENDPOINTS } from '../../config/api';

export default function Announcements() {
    const [announcements, setAnnouncements] = useState([]);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState(null);

    // 🌟 Fetch Database Announcements
    useEffect(() => {
        const fetchAnnouncements = async () => {
            const token = localStorage.getItem('token');
            try {
                setIsLoading(true);
                const response = await fetch(API_ENDPOINTS.ANNOUNCEMENTS.GET_ACTIVE, {
                    method: 'GET',
                    headers: {
                        'Content-Type': 'application/json',
                        'Authorization': `Bearer ${token}`,
                        'ngrok-skip-browser-warning': 'true'
                    }
                });

                if (!response.ok) {
                    throw new Error('Failed to fetch announcements.');
                }

                const data = await response.json();

                const formattedData = data.map((ann) => {
                    const words = (ann.content || '').split(' ');
                    const titleFallback = words.length > 6
                        ? words.slice(0, 6).join(' ') + '...'
                        : ann.content || 'System Update';

                    // 🌟 Stricter check for null/empty dates to ensure permanent posts never show an expiry date
                    let actualDueDate = ann.expires_at;
                    if (!actualDueDate || actualDueDate === 'null' || actualDueDate === '') {
                        actualDueDate = null;
                    }

                    return {
                        id: ann.id,
                        title: titleFallback,
                        message: ann.content || '',
                        link: ann.link || null,
                        type: 'System',
                        postedAt: ann.created_at || new Date().toISOString(),
                        dueDate: actualDueDate,
                        priority: ann.is_pinned ? 'high' : 'normal',
                    };
                });

                setAnnouncements(formattedData);
            } catch (err) {
                console.error("Error loading announcements:", err);
                setError(err.message);
            } finally {
                setIsLoading(false);
            }
        };

        fetchAnnouncements();
    }, []);

    // Sort announcements: Pinned first, then by date (newest first)
    const sortedAnnouncements = [...announcements].sort((a, b) => {
        if (a.priority === 'high' && b.priority !== 'high') return -1;
        if (a.priority !== 'high' && b.priority === 'high') return 1;
        return new Date(b.postedAt) - new Date(a.postedAt);
    });

    return (
        <div className="bg-background text-on-surface min-h-screen antialiased overflow-x-hidden flex flex-col">
            <Navbar />

            <main className="flex-1 pt-28 px-6 md:px-12 pb-24 max-w-[1000px] mx-auto w-full">
                {/* Header Section */}
                <header className="mb-10 text-center md:text-left">
                    <h1 className="font-display-lg text-display-lg text-primary mb-3">Platform Announcements</h1>
                    <p className="font-body-md text-on-surface-variant max-w-2xl">
                        Stay up to date with the latest events, system updates, and new resources on the Unsaid Wall. Action items and deadlines are highlighted below.
                    </p>
                </header>

                {/* Announcements List Container */}
                <div className="space-y-6">
                    {isLoading ? (
                        <div className="glass-card rounded-2xl p-12 text-center border border-outline-variant/30 text-on-surface-variant animate-pulse">
                            Loading active announcements from database...
                        </div>
                    ) : error ? (
                        <div className="glass-card rounded-2xl p-12 text-center border border-error/40 bg-error/5">
                            <span className="material-symbols-outlined text-5xl mb-4 text-error">error</span>
                            <h3 className="font-headline-md text-xl text-error mb-2">Something went wrong</h3>
                            <p className="text-on-surface-variant">{error}</p>
                        </div>
                    ) : sortedAnnouncements.length > 0 ? (
                        sortedAnnouncements.map((item) => {
                            const isExpired = item.dueDate ? new Date(item.dueDate) < new Date() : false;

                            return (
                                <article key={item.id} className={`glass-card relative overflow-hidden rounded-2xl p-6 md:p-8 border ${isExpired ? 'border-error/40 shadow-[0_0_15px_rgba(176,37,0,0.05)]' : 'border-outline-variant/30 shadow-sm'} ${item.priority === 'high' ? 'ring-2 ring-primary/20 bg-surface-container-low/80' : ''} transition-all hover:-translate-y-1`}>

                                    {/* Left Accent Color Strip */}
                                    <div className={`absolute left-0 top-0 bottom-0 w-1.5 ${isExpired ? 'bg-error' : 'bg-primary'}`}></div>

                                    <div className="pl-4 md:pl-6 flex flex-col">

                                        <div className="flex flex-wrap items-center gap-3 mb-3">
                                            <div className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${isExpired ? 'bg-error-container text-on-error-container' : 'bg-primary-container text-on-primary-container'}`}>
                                                <span className="material-symbols-outlined">campaign</span>
                                            </div>
                                            <h3 className="font-headline-md text-xl text-on-surface font-bold">{item.title}</h3>
                                            <span className="bg-surface-variant text-on-surface-variant px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider">
                                                {item.type}
                                            </span>

                                            {/* Pinned Badge */}
                                            {item.priority === 'high' && (
                                                <span className="text-[10px] font-bold text-secondary uppercase tracking-widest flex items-center gap-1 ml-1">
                                                    <span className="material-symbols-outlined text-[14px]" style={{ fontVariationSettings: "'FILL' 1" }}>keep</span>
                                                    Pinned
                                                </span>
                                            )}
                                        </div>

                                        <p className="font-body-md text-on-surface leading-relaxed mb-4">
                                            {item.message}
                                        </p>

                                        <div className="flex flex-wrap items-center gap-4 text-xs text-on-surface-variant font-medium mt-1">
                                            <div className="flex items-center gap-1">
                                                <span className="material-symbols-outlined text-[14px]">schedule</span>
                                                Posted: {new Date(item.postedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}
                                            </div>

                                            {/* Expiry Date Display in Red Color */}
                                            {item.dueDate && (
                                                <div className="flex items-center gap-1 text-error font-semibold">
                                                    <span className="material-symbols-outlined text-[14px]">event_busy</span>
                                                    {isExpired ? 'Expired' : 'Expires'}: {new Date(item.dueDate).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}
                                                </div>
                                            )}

                                            {item.link && (
                                                <a
                                                    href={item.link}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    className="text-primary hover:underline inline-flex items-center gap-0.5 font-bold ml-auto"
                                                >
                                                    <span className="material-symbols-outlined text-[14px]">link</span>
                                                    View Details
                                                </a>
                                            )}
                                        </div>

                                    </div>
                                </article>
                            );
                        })
                    ) : (
                        <div className="glass-card rounded-2xl p-12 text-center border border-outline-variant/20">
                            <span className="material-symbols-outlined text-5xl mb-4 text-primary opacity-50">campaign</span>
                            <h3 className="font-headline-md text-xl text-on-surface mb-2">No Active Announcements</h3>
                            <p className="text-on-surface-variant">You're all caught up! Check back later for updates.</p>
                        </div>
                    )}
                </div>
            </main>
        </div>
    );
}