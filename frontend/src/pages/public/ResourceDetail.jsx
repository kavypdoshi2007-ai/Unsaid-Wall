import React, { useState, useEffect } from 'react';
import { useParams, useLocation, useNavigate } from 'react-router-dom';
import Navbar from '../../components/Navbar';
import { API_ENDPOINTS } from '../../config/api';

export default function ResourceDetail() {
    const { id } = useParams();
    const location = useLocation();
    const navigate = useNavigate();

    const [resource, setResource] = useState(location.state?.resource || null);
    const [loading, setLoading] = useState(!location.state?.resource);
    const [error, setError] = useState(null);

    // Interactive States
    const [isBookmarked, setIsBookmarked] = useState(false);
    const [isShareModalOpen, setIsShareModalOpen] = useState(false);
    const [copied, setCopied] = useState(false);

    useEffect(() => {
        if (!resource && id) {
            const fetchResourceDetail = async () => {
                setLoading(true);
                try {
                    const response = await fetch(`${API_ENDPOINTS.RESOURCES.GET_ALL}/${id}`, {
                        method: 'GET',
                        headers: {
                            'Content-Type': 'application/json',
                            'ngrok-skip-browser-warning': 'true'
                        }
                    });
                    if (!response.ok) throw new Error(`Error: ${response.status}`);
                    const data = await response.json();
                    setResource(data);
                } catch (err) {
                    console.error("Error fetching resource detail:", err);
                    setError(err.message);
                } finally {
                    setLoading(false);
                }
            };
            fetchResourceDetail();
        }
    }, [id, resource]);

    // Clean Share Payload Data
    const titleText = resource?.title || 'Check out this mental health resource';
    const descText = resource?.description 
        ? `${resource.description.slice(0, 150)}...` 
        : 'Explore this mental health resource on Unsaid Wall.';
    const shareUrl = window.location.href;
    const fullFormattedMessage = `${titleText}\n\n${descText}\n\nLink: ${shareUrl}`;

    // Share Actions
    const handleCopyMessage = async () => {
        try {
            await navigator.clipboard.writeText(fullFormattedMessage);
            setCopied(true);
            setTimeout(() => setCopied(false), 2500);
        } catch (err) {
            console.error('Failed to copy text:', err);
        }
    };

    const handleWhatsAppShare = () => {
        const waText = encodeURIComponent(`*${titleText}*\n\n${descText}\n\n*Link:* ${shareUrl}`);
        window.open(`https://api.whatsapp.com/send?text=${waText}`, '_blank');
    };

    const handleEmailShare = () => {
        const subject = encodeURIComponent(`Resource: ${titleText}`);
        const body = encodeURIComponent(`I thought you might find this helpful:\n\n${titleText}\n\n${descText}\n\nLink:\n${shareUrl}`);
        window.location.href = `mailto:?subject=${subject}&body=${body}`;
    };

    const handleTwitterShare = () => {
        const tweetText = encodeURIComponent(`${titleText}\n\n${shareUrl}`);
        window.open(`https://twitter.com/intent/tweet?text=${tweetText}`, '_blank');
    };

    const getTypeIcon = (type) => {
        switch ((type || '').toLowerCase()) {
            case 'article': return 'article';
            case 'audio': return 'headphones';
            case 'video': return 'play_circle';
            case 'external link': return 'link';
            default: return 'description';
        }
    };

    return (
        <div className="font-body-md text-on-surface antialiased overflow-x-hidden min-h-screen bg-background relative">
            <Navbar />

            <main className="pt-28 pb-32 px-6 md:px-8 w-full max-w-4xl mx-auto space-y-6">
                
                {/* Navigation & Action Bar */}
                <div className="flex items-center justify-between">
                    <button
                        onClick={() => navigate(-1)}
                        className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-surface-container hover:bg-primary/10 text-primary font-bold text-sm transition-all cursor-pointer shadow-sm group"
                    >
                        <span className="material-symbols-outlined text-[18px] group-hover:-translate-x-1 transition-transform">
                            arrow_back
                        </span>
                        Back to Library
                    </button>

                    {/* Bookmark Button */}
                    <button
                        onClick={() => setIsBookmarked(!isBookmarked)}
                        className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-full border text-xs font-bold transition-all cursor-pointer ${
                            isBookmarked 
                                ? 'bg-primary/10 border-primary text-primary' 
                                : 'bg-surface border-outline-variant/40 text-on-surface-variant hover:text-primary'
                        }`}
                    >
                        <span 
                            className="material-symbols-outlined text-[18px]" 
                            style={{ fontVariationSettings: isBookmarked ? "'FILL' 1" : "'FILL' 0" }}
                        >
                            bookmark
                        </span>
                        {isBookmarked ? 'Saved' : 'Save Resource'}
                    </button>
                </div>

                {loading ? (
                    <div className="glass-card rounded-3xl p-16 text-center border border-outline-variant/30 text-on-surface-variant animate-pulse space-y-4">
                        <span className="material-symbols-outlined text-4xl text-primary animate-spin">sync</span>
                        <p className="italic font-medium">Loading resource details...</p>
                    </div>
                ) : error ? (
                    <div className="glass-card p-12 text-center rounded-3xl border border-error/30 bg-error/5 space-y-3">
                        <span className="material-symbols-outlined text-4xl text-error">warning</span>
                        <h3 className="font-bold text-lg text-error">Unable to display resource</h3>
                        <p className="text-sm text-on-surface-variant">{error}</p>
                    </div>
                ) : resource ? (
                    <article className="glass-card rounded-3xl border border-outline-variant/30 bg-surface/80 shadow-lg overflow-hidden transition-all">
                        
                        {/* Gradient Accent Bar */}
                        <div className="h-2 w-full bg-gradient-to-r from-primary via-primary-container to-secondary" />

                        <div className="p-8 md:p-12 space-y-8">
                            
                            {/* Meta & Badges Header */}
                            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-outline-variant/20 pb-6">
                                <div className="flex items-center gap-2.5 flex-wrap">
                                    <span className="text-xs uppercase font-extrabold tracking-widest text-primary bg-primary/10 px-3.5 py-1.5 rounded-full">
                                        {resource.category || "General Wellness"}
                                    </span>
                                    <span className="text-xs uppercase font-bold tracking-widest text-on-surface-variant bg-surface-variant/60 px-3.5 py-1.5 rounded-full flex items-center gap-1.5">
                                        <span className="material-symbols-outlined text-[14px]">{getTypeIcon(resource.type)}</span>
                                        {resource.type || 'Resource'}
                                    </span>
                                    {resource.is_pinned && (
                                        <span className="text-xs uppercase font-bold tracking-widest text-secondary bg-secondary/10 px-3.5 py-1.5 rounded-full flex items-center gap-1">
                                            <span className="material-symbols-outlined text-[14px]" style={{ fontVariationSettings: "'FILL' 1" }}>keep</span>
                                            Featured
                                        </span>
                                    )}
                                </div>

                                <div className="text-xs font-semibold text-on-surface-variant flex items-center gap-1.5">
                                    <span className="material-symbols-outlined text-[16px]">schedule</span>
                                    Added {resource.created_at ? new Date(resource.created_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : 'Recently'}
                                </div>
                            </div>

                            {/* Resource Title */}
                            <h1 className="font-display-lg text-3xl md:text-5xl font-extrabold text-on-surface leading-tight tracking-tight">
                                {resource.title || "Untitled Resource"}
                            </h1>

                            {/* Content Description */}
                            <div className="bg-surface-container-lowest/60 rounded-2xl p-6 md:p-8 border border-outline-variant/20 space-y-4 shadow-inner">
                                <h2 className="text-xs font-bold uppercase tracking-widest text-primary flex items-center gap-2">
                                    <span className="material-symbols-outlined text-[18px]">notes</span>
                                    Overview & Core Information
                                </h2>
                                <p className="text-on-surface font-body-md text-base md:text-lg leading-relaxed whitespace-pre-line">
                                    {resource.description || resource.content || "No description provided for this resource."}
                                </p>
                            </div>

                            {/* Action Row */}
                            <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-4 border-t border-outline-variant/20">
                                {(resource.url || resource.link) ? (
                                    <a
                                        href={resource.url || resource.link}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="w-full sm:w-auto inline-flex items-center justify-center gap-2.5 py-4 px-8 bg-primary text-on-primary font-bold text-base rounded-2xl shadow-lg shadow-primary/20 hover:scale-[1.02] active:scale-[0.98] transition-all cursor-pointer group"
                                    >
                                        <span>Launch External Resource</span>
                                        <span className="material-symbols-outlined text-[20px] group-hover:translate-x-1 transition-transform">
                                            open_in_new
                                        </span>
                                    </a>
                                ) : (
                                    <span className="text-xs italic text-on-surface-variant">No external link provided.</span>
                                )}

                                {/* Share Button */}
                                <button
                                    onClick={() => setIsShareModalOpen(true)}
                                    className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-4 rounded-2xl border border-outline-variant/40 bg-surface-container-low hover:bg-surface-variant text-on-surface font-bold text-sm transition-all cursor-pointer"
                                >
                                    <span className="material-symbols-outlined text-[18px]">share</span>
                                    Share Resource
                                </button>
                            </div>

                        </div>
                    </article>
                ) : null}
            </main>

            {/* Fixed Overlay Modal with Explicit Width */}
            {isShareModalOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-md p-4">
                    <div className="glass-card bg-surface w-full min-w-[300px] max-w-md rounded-3xl p-6 border border-outline-variant/30 shadow-2xl space-y-5 block">
                        
                        <div className="flex items-center justify-between border-b border-outline-variant/20 pb-3">
                            <h3 className="text-base font-bold text-on-surface flex items-center gap-2">
                                <span className="material-symbols-outlined text-primary">share</span>
                                Share Resource
                            </h3>
                            <button
                                onClick={() => setIsShareModalOpen(false)}
                                className="w-8 h-8 rounded-full bg-surface-container flex items-center justify-center text-on-surface-variant hover:text-on-surface cursor-pointer shrink-0"
                            >
                                <span className="material-symbols-outlined text-[18px]">close</span>
                            </button>
                        </div>

                        {/* Text Preview Box */}
                        <div className="space-y-1.5 w-full">
                            <label className="text-[11px] font-bold text-on-surface-variant uppercase tracking-wider block">
                                Preview Share Message
                            </label>
                            <div className="p-3 bg-surface-container-lowest rounded-xl border border-outline-variant/30 text-xs text-on-surface leading-relaxed max-h-40 overflow-y-auto break-words select-all space-y-1.5 w-full">
                                <p className="font-bold text-xs text-on-surface">{titleText}</p>
                                <p className="text-on-surface-variant text-[11px] leading-snug">{descText}</p>
                                <div className="text-primary font-mono text-[10px] break-all bg-surface-container/50 p-2 rounded-lg mt-1 w-full block">
                                    {shareUrl}
                                </div>
                            </div>
                        </div>

                        {/* Platform Action Buttons Grid */}
                        <div className="grid grid-cols-2 gap-2.5 w-full">
                            <button
                                onClick={handleWhatsAppShare}
                                className="flex items-center justify-center gap-2 p-3 rounded-xl bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-600 font-bold text-xs transition-all cursor-pointer w-full"
                            >
                                <span className="material-symbols-outlined text-[16px]">chat</span>
                                WhatsApp
                            </button>

                            <button
                                onClick={handleEmailShare}
                                className="flex items-center justify-center gap-2 p-3 rounded-xl bg-primary/10 hover:bg-primary/20 text-primary font-bold text-xs transition-all cursor-pointer w-full"
                            >
                                <span className="material-symbols-outlined text-[16px]">mail</span>
                                Email
                            </button>

                            <button
                                onClick={handleTwitterShare}
                                className="flex items-center justify-center gap-2 p-3 rounded-xl bg-sky-500/10 hover:bg-sky-500/20 text-sky-600 font-bold text-xs transition-all cursor-pointer w-full"
                            >
                                <span className="material-symbols-outlined text-[16px]">tag</span>
                                X (Twitter)
                            </button>

                            <button
                                onClick={handleCopyMessage}
                                className={`flex items-center justify-center gap-2 p-3 rounded-xl font-bold text-xs transition-all cursor-pointer w-full ${
                                    copied 
                                        ? 'bg-emerald-500 text-white' 
                                        : 'bg-surface-container hover:bg-surface-variant text-on-surface'
                                }`}
                            >
                                <span className="material-symbols-outlined text-[16px]">
                                    {copied ? 'check' : 'content_copy'}
                                </span>
                                {copied ? 'Copied!' : 'Copy Text'}
                            </button>
                        </div>

                    </div>
                </div>
            )}
        </div>
    );
}