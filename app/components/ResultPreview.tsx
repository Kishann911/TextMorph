"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import { Download, RotateCcw, CheckCircle, ChevronsLeftRight } from "lucide-react";

interface ResultPreviewProps {
    originalUrl: string;
    resultUrl: string;
    onReset: () => void;
}

export default function ResultPreview({
    originalUrl,
    resultUrl,
    onReset,
}: ResultPreviewProps) {
    const [sliderPosition, setSliderPosition] = useState(50);

    return (
        <div className="flex flex-col items-center">
            <motion.div
                initial={{ y: -20, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                className="text-center mb-8"
            >
                <motion.div
                    initial={{ scale: 0 }}
                    animate={{ scale: 1 }}
                    transition={{ type: "spring", delay: 0.2 }}
                    className="inline-flex items-center gap-3 px-8 py-4 rounded-full bg-gradient-to-r from-green-500/20 to-emerald-500/20 border-2 border-green-400/50 mb-6 shadow-xl shadow-green-500/20"
                >
                    <CheckCircle className="w-7 h-7 text-green-400" strokeWidth={2.5} />
                    <span className="text-green-200 font-bold text-lg">Processing Complete!</span>
                </motion.div>

                <h2 className="text-5xl font-black mb-3 text-white">
                    Your Result
                </h2>
                <p className="text-blue-200 text-lg flex items-center justify-center gap-2">
                    <ChevronsLeftRight className="w-5 h-5" />
                    Drag the slider to compare before and after
                </p>
            </motion.div>

            {/* Before/After Slider */}
            <motion.div
                initial={{ scale: 0.9, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ delay: 0.3 }}
                className="relative w-full max-w-4xl rounded-3xl overflow-hidden bg-white/10 backdrop-blur-xl border border-white/20 p-6 shadow-2xl"
            >
                <div className="relative aspect-video rounded-2xl overflow-hidden shadow-lg">
                    {/* Original image */}
                    <img
                        src={originalUrl}
                        alt="Original"
                        className="absolute inset-0 w-full h-full object-contain bg-gray-900"
                    />

                    {/* Result image with clip */}
                    <div
                        className="absolute inset-0"
                        style={{
                            clipPath: `inset(0 ${100 - sliderPosition}% 0 0)`,
                        }}
                    >
                        <img
                            src={resultUrl}
                            alt="Result"
                            className="w-full h-full object-contain bg-gray-900"
                        />
                    </div>

                    {/* Slider */}
                    <div
                        className="absolute top-0 bottom-0 w-1 bg-gradient-to-b from-blue-400 via-cyan-400 to-blue-400 cursor-ew-resize z-10 shadow-lg"
                        style={{ left: `${sliderPosition}%` }}
                    >
                        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-14 h-14 rounded-full bg-white shadow-2xl flex items-center justify-center border-4 border-blue-400">
                            <ChevronsLeftRight className="w-6 h-6 text-blue-600" strokeWidth={2.5} />
                        </div>
                    </div>

                    {/* Draggable area */}
                    <input
                        type="range"
                        min="0"
                        max="100"
                        value={sliderPosition}
                        onChange={(e) => setSliderPosition(Number(e.target.value))}
                        className="absolute inset-0 w-full h-full opacity-0 cursor-ew-resize z-20"
                    />

                    {/* Labels */}
                    <div className="absolute top-4 left-4 px-5 py-2 rounded-full bg-black/70 backdrop-blur-sm text-white text-sm font-bold shadow-lg">
                        Before
                    </div>
                    <div className="absolute top-4 right-4 px-5 py-2 rounded-full bg-gradient-to-r from-blue-500 to-cyan-500 text-white text-sm font-bold shadow-lg">
                        After
                    </div>
                </div>
            </motion.div>

            {/* Action buttons */}
            <motion.div
                initial={{ y: 20, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                transition={{ delay: 0.5 }}
                className="flex flex-col sm:flex-row gap-4 mt-8"
            >
                <motion.a
                    href={resultUrl}
                    download
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.95 }}
                    className="px-10 py-4 rounded-full bg-gradient-to-r from-blue-500 to-cyan-500 text-white font-bold shadow-2xl shadow-blue-500/50 hover:shadow-blue-500/70 transition-shadow flex items-center gap-3"
                >
                    <Download className="w-6 h-6" strokeWidth={2.5} />
                    Download Result
                </motion.a>

                <motion.button
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.95 }}
                    onClick={onReset}
                    className="px-10 py-4 rounded-full bg-white/10 backdrop-blur-xl border-2 border-white/30 text-white font-bold hover:bg-white/20 transition-colors flex items-center gap-3 shadow-xl"
                >
                    <RotateCcw className="w-6 h-6" strokeWidth={2.5} />
                    Start New Edit
                </motion.button>
            </motion.div>
        </div>
    );
}
