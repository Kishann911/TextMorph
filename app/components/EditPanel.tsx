"use client";

import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Check, Type, Search, ChevronDown, RotateCcw, RotateCw, Plus, Square, CheckSquare } from "lucide-react";

interface DetectedBox {
    id: string;
    text: string;
    confidence: number;
    bbox: { x: number; y: number; width: number; height: number };
}

interface EditPanelProps {
    imageUrl: string;
    boxes: DetectedBox[];
    selectedBoxIds: string[];
    onSelectBoxIds: (ids: string[]) => void;
    onEdit: (newText: string, targetBoxIds?: string[]) => void;
    onUndo: () => void;
    onRedo: () => void;
    canUndo: boolean;
    canRedo: boolean;
}

export default function EditPanel({
    imageUrl,
    boxes,
    selectedBoxIds,
    onSelectBoxIds,
    onEdit,
    onUndo,
    onRedo,
    canUndo,
    canRedo
}: EditPanelProps) {
    const [newText, setNewText] = useState("");
    const [searchTerm, setSearchTerm] = useState("");
    const [displayLimit, setDisplayLimit] = useState(10);

    const filteredBoxes = boxes.filter(box =>
        box.text.toLowerCase().includes(searchTerm.toLowerCase())
    );

    const displayedBoxes = filteredBoxes.slice(0, displayLimit);
    const selectedBoxes = boxes.filter(b => selectedBoxIds.includes(b.id));

    // Real-time canvas feedback
    useEffect(() => {
        if (typeof window === "undefined") return;

        const updateCanvas = () => {
            const canvas = document.getElementById('feedback-canvas') as HTMLCanvasElement;
            const img = document.getElementById('base-image') as HTMLImageElement;
            if (!canvas || !img) return;

            const ctx = canvas.getContext('2d');
            if (!ctx) return;

            canvas.width = img.clientWidth;
            canvas.height = img.clientHeight;
            ctx.clearRect(0, 0, canvas.width, canvas.height);

            if (selectedBoxIds.length > 0 && newText.trim()) {
                const scaleX = img.clientWidth / img.naturalWidth;
                const scaleY = img.clientHeight / img.naturalHeight;

                selectedBoxes.forEach(box => {
                    const { x, y, width, height } = box.bbox;
                    const scaledX = x * scaleX;
                    const scaledY = y * scaleY;
                    const scaledW = width * scaleX;
                    const scaledH = height * scaleY;

                    ctx.fillStyle = "rgba(0, 0, 0, 0.9)";
                    ctx.fillRect(scaledX, scaledY, scaledW, scaledH);

                    // Intelligent Font Fitting
                    let minSize = 4;
                    let maxSize = scaledH;
                    let optimalSize = 12;

                    while (minSize <= maxSize) {
                        const mid = Math.floor((minSize + maxSize) / 2);
                        ctx.font = `bold ${mid}px Inter, sans-serif`;
                        const metrics = ctx.measureText(newText);
                        if (metrics.width < scaledW * 0.9) {
                            optimalSize = mid;
                            minSize = mid + 1;
                        } else {
                            maxSize = mid - 1;
                        }
                    }

                    ctx.fillStyle = "white";
                    ctx.font = `bold ${optimalSize}px Inter, sans-serif`;
                    ctx.textBaseline = "middle";
                    ctx.textAlign = "center";
                    ctx.fillText(newText, scaledX + scaledW / 2, scaledY + scaledH / 2, scaledW);
                });
            }
        };

        setTimeout(updateCanvas, 10);
        window.addEventListener('resize', updateCanvas);
        return () => {
            window.removeEventListener('resize', updateCanvas);
        };
    }, [newText, selectedBoxIds, boxes]);

    const handleSubmit = () => {
        if (newText.trim() && selectedBoxIds.length > 0) {
            onEdit(newText);
            setNewText("");
        }
    };

    const toggleSelect = (id: string, isShift: boolean) => {
        if (isShift) {
            onSelectBoxIds(selectedBoxIds.includes(id)
                ? selectedBoxIds.filter(bid => bid !== id)
                : [...selectedBoxIds, id]
            );
        } else {
            onSelectBoxIds([id]);
        }
    };

    return (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            <motion.div
                initial={{ x: -20, opacity: 0 }}
                animate={{ x: 0, opacity: 1 }}
                className="relative rounded-3xl overflow-hidden bg-white/10 backdrop-blur-xl border border-white/20 p-6 shadow-2xl h-fit"
            >
                <div className="relative group">
                    <img
                        id="base-image"
                        src={imageUrl}
                        alt="Original"
                        className="w-full h-auto rounded-2xl shadow-lg"
                    />
                    <canvas
                        id="feedback-canvas"
                        className="absolute inset-0 w-full h-auto rounded-2xl pointer-events-none"
                    />
                    <svg className="absolute inset-0 w-full h-full pointer-events-none">
                        {boxes.map((box) => (
                            <motion.rect
                                key={box.id}
                                x={box.bbox.x}
                                y={box.bbox.y}
                                width={box.bbox.width}
                                height={box.bbox.height}
                                fill={selectedBoxIds.includes(box.id) ? "rgba(6, 182, 212, 0.2)" : "none"}
                                stroke={selectedBoxIds.includes(box.id) ? "#06b6d4" : "#3b82f6"}
                                strokeWidth={selectedBoxIds.includes(box.id) ? "4" : "2"}
                                initial={{ opacity: 0 }}
                                animate={{ opacity: 1 }}
                                className="cursor-pointer pointer-events-auto"
                                onClick={(e) => toggleSelect(box.id, e.shiftKey)}
                                role="button"
                                aria-pressed={selectedBoxIds.includes(box.id)}
                                aria-label={`Select text block: ${box.text.substring(0, 50)}`}
                            />
                        ))}
                    </svg>
                </div>
            </motion.div>

            <div className="flex flex-col gap-6">
                <div className="flex items-center justify-between gap-4 bg-white/10 backdrop-blur-xl border border-white/20 p-4 rounded-3xl shadow-xl">
                    <div className="flex gap-2">
                        <button
                            onClick={onUndo}
                            disabled={!canUndo}
                            className="p-3 rounded-xl bg-white/5 border border-white/10 text-white disabled:opacity-30 hover:bg-white/10 transition-colors"
                            title="Undo (Ctrl+Z)"
                            aria-label="Undo last change"
                        >
                            <RotateCcw className="w-5 h-5" />
                        </button>
                        <button
                            onClick={onRedo}
                            disabled={!canRedo}
                            className="p-3 rounded-xl bg-white/5 border border-white/10 text-white disabled:opacity-30 hover:bg-white/10 transition-colors"
                            title="Redo (Ctrl+Shift+Z)"
                            aria-label="Redo last undone change"
                        >
                            <RotateCw className="w-5 h-5" />
                        </button>
                    </div>

                    <div className="flex gap-2">
                        <button
                            onClick={() => onSelectBoxIds(boxes.map(b => b.id))}
                            className="px-4 py-2 rounded-xl bg-white/5 border border-white/10 text-xs text-blue-200 font-bold hover:bg-white/10 transition-colors"
                            aria-label="Select all detected text blocks"
                        >
                            Select All
                        </button>
                        <button
                            onClick={() => onSelectBoxIds([])}
                            className="px-4 py-2 rounded-xl bg-white/5 border border-white/10 text-xs text-blue-200 font-bold hover:bg-white/10 transition-colors"
                            aria-label="Clear all selected text blocks"
                        >
                            Clear
                        </button>
                    </div>
                </div>

                <div className="rounded-3xl bg-white/10 backdrop-blur-xl border border-white/20 p-8 shadow-2xl">
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
                        <h3 className="text-2xl font-bold text-white flex items-center gap-3">
                            <Type className="w-7 h-7 text-cyan-400" />
                            Blocks
                        </h3>
                        <div className="relative group">
                            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-blue-300 transition-colors" />
                            <input
                                type="text"
                                placeholder="Search..."
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                                className="pl-9 pr-4 py-2 bg-white/5 border border-white/10 rounded-xl text-sm text-white focus:outline-none focus:border-cyan-400/50 w-full md:w-40 transition-all"
                            />
                        </div>
                    </div>

                    <div className="space-y-3 max-h-[400px] overflow-y-auto custom-scrollbar pr-2">
                        <AnimatePresence mode="popLayout">
                            {displayedBoxes.map((box, idx) => (
                                <motion.button
                                    key={box.id}
                                    layout
                                    initial={{ opacity: 0, y: 10 }}
                                    animate={{ opacity: 1, y: 0 }}
                                    exit={{ opacity: 0, scale: 0.95 }}
                                    transition={{ delay: idx * 0.03 }}
                                    onClick={(e) => toggleSelect(box.id, e.shiftKey)}
                                    className={`w-full p-4 rounded-2xl text-left transition-all ${selectedBoxIds.includes(box.id)
                                        ? "bg-gradient-to-r from-blue-500/30 to-cyan-500/30 border-2 border-cyan-400 shadow-lg shadow-cyan-500/10"
                                        : "bg-white/5 border-2 border-white/10 hover:border-blue-400/50"
                                        }`}
                                >
                                    <div className="flex items-center justify-between mb-2">
                                        <div className="flex items-center gap-2">
                                            {selectedBoxIds.includes(box.id)
                                                ? <CheckSquare className="w-4 h-4 text-cyan-400" />
                                                : <Square className="w-4 h-4 text-white/20" />
                                            }
                                            <span className="text-sm text-blue-300 font-medium">Unit {idx + 1}</span>
                                        </div>
                                        <span className="text-xs text-cyan-400 font-mono">
                                            {Math.round(box.confidence * 100)}%
                                        </span>
                                    </div>
                                    <p className="text-white font-medium line-clamp-2 leading-relaxed pl-6">
                                        {box.text}
                                    </p>
                                </motion.button>
                            ))}
                        </AnimatePresence>

                        {filteredBoxes.length > displayLimit && (
                            <button
                                onClick={() => setDisplayLimit(prev => prev + 10)}
                                className="w-full py-4 border-2 border-dashed border-white/10 rounded-2xl text-blue-300 hover:text-white transition-all flex items-center justify-center gap-2"
                            >
                                <ChevronDown className="w-4 h-4" />
                                More ({filteredBoxes.length - displayLimit})
                            </button>
                        )}
                    </div>
                </div>

                <AnimatePresence>
                    {selectedBoxIds.length > 0 && (
                        <motion.div
                            initial={{ y: 20, opacity: 0 }}
                            animate={{ y: 0, opacity: 1 }}
                            exit={{ y: 20, opacity: 0 }}
                            className="rounded-3xl bg-gradient-to-br from-blue-500/10 to-cyan-500/10 backdrop-blur-xl border border-cyan-400/30 p-8 shadow-2xl"
                        >
                            <h4 className="text-xl font-bold text-white flex items-center gap-2 mb-6">
                                <Check className="w-6 h-6 text-cyan-400" />
                                {selectedBoxIds.length > 1 ? `Batch Edit (${selectedBoxIds.length})` : 'Edit'}
                            </h4>
                            <div className="space-y-4">
                                <input
                                    type="text"
                                    value={newText}
                                    onChange={(e) => setNewText(e.target.value)}
                                    onKeyDown={(e) => e.key === 'Enter' && handleSubmit()}
                                    placeholder="Enter new text..."
                                    className="w-full p-4 rounded-xl bg-white/5 border border-white/10 text-white placeholder-blue-300/50 focus:border-cyan-400 focus:outline-none transition-colors"
                                    autoFocus
                                />
                                <motion.button
                                    whileHover={{ scale: 1.02 }}
                                    whileTap={{ scale: 0.98 }}
                                    onClick={handleSubmit}
                                    disabled={!newText.trim()}
                                    className="w-full py-4 rounded-xl bg-gradient-to-r from-blue-500 to-cyan-500 text-white font-bold disabled:opacity-50 shadow-lg shadow-blue-500/30 transition-shadow flex items-center justify-center gap-2"
                                >
                                    <Plus className="w-5 h-5" />
                                    {selectedBoxIds.length > 1 ? 'Apply to All' : 'Apply'}
                                </motion.button>
                            </div>
                        </motion.div>
                    )}
                </AnimatePresence>
            </div>
        </div>
    );
}
