'use client';

import { useState } from 'react';
import { motion } from 'framer-motion';
import { cn } from '@/lib/utils';
import { t } from '@/lib/i18n';
import PhotoPrivacyReminder from './PhotoPrivacyReminder';

interface Props {
    lang: string;
    error: string | null;
    onFile: (file: File) => void;
    onBack: () => void;
}

export default function UploadDropzone({ lang, error, onFile, onBack }: Props) {
    const [isDragging, setIsDragging] = useState(false);

    const onDragOver = (e: React.DragEvent) => { e.preventDefault(); setIsDragging(true); };
    const onDragLeave = () => setIsDragging(false);
    const onDrop = (e: React.DragEvent) => {
        e.preventDefault();
        setIsDragging(false);
        if (e.dataTransfer.files?.[0]) onFile(e.dataTransfer.files[0]);
    };

    return (
        <motion.div
            key="upload"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="space-y-4"
        >
            <div
                className={cn(
                    'relative flex flex-col items-center justify-center w-full min-h-[340px] rounded-3xl border-2 border-dashed transition-all duration-300 overflow-hidden',
                    isDragging
                        ? 'border-primary bg-primary/10 scale-[1.02]'
                        : 'border-outline-variant/30 bg-surface-container/30 backdrop-blur-md',
                    'focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/30',
                    'has-[:focus-visible]:ring-primary has-[:focus-visible]:ring-offset-2'
                )}
                onDragOver={onDragOver}
                onDragLeave={onDragLeave}
                onDrop={onDrop}
            >
                <div className="flex flex-col items-center gap-6 p-8 w-full justify-center">
                    <div className="p-4 rounded-full bg-surface-container/50">
                        <span className="material-symbols-outlined text-5xl text-on-surface">upload</span>
                    </div>
                    <div className="text-center space-y-2">
                        <h3 className="text-lg font-medium text-on-surface">{t(lang, 'tapToUpload')}</h3>
                        <p className="text-sm text-on-surface-variant">{t(lang, 'dragDrop')}</p>
                        <p className="text-xs text-on-surface-variant/50">{t(lang, 'maxSize')}</p>
                        <PhotoPrivacyReminder />
                    </div>
                    <input
                        type="file"
                        accept="image/*"
                        aria-label="Choose a photo to upload"
                        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-20"
                        onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])}
                    />
                </div>

                <div aria-live="polite" role="status" className="absolute bottom-6 max-w-full px-4">
                    {error && (
                        <div className="inline-flex items-center gap-2 text-primary bg-primary/10 px-4 py-2 rounded-full text-sm">
                            <span className="material-symbols-outlined text-base text-primary">error</span>
                            {error}
                        </div>
                    )}
                </div>
            </div>

            <button
                onClick={onBack}
                className="w-full py-3 rounded-2xl border border-outline-variant/20 text-on-surface-variant hover:text-on-surface hover:bg-surface-container/30 transition-all text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
            >
                {t(lang, 'back')}
            </button>
        </motion.div>
    );
}
