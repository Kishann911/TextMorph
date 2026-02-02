"use client";

import { useCallback } from "react";
import { motion } from "framer-motion";
import { useDropzone } from "react-dropzone";
import { Upload, FileImage, Sparkles, Zap, Shield } from "lucide-react";

interface ImageUploaderProps {
    onUpload: (file: File) => void;
}

export default function ImageUploader({ onUpload }: ImageUploaderProps) {
    const onDrop = useCallback(
        (acceptedFiles: File[]) => {
            if (acceptedFiles[0]) {
                onUpload(acceptedFiles[0]);
            }
        },
        [onUpload]
    );

    const { getRootProps, getInputProps, isDragActive } = useDropzone({
        onDrop,
        accept: {
            "image/*": [".png", ".jpg", ".jpeg", ".webp"],
        },
        maxFiles: 1,
    });

    const { ...rootProps } = getRootProps();

    return (
        <div className="flex flex-col items-center justify-center">
            <motion.div
                initial={{ scale: 0.9, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ duration: 0.5 }}
                className="text-center mb-12"
            >
                <h2 className="text-5xl md:text-6xl font-black mb-4 text-gray-900">
                    Ready to Transform?
                </h2>
                <p className="text-xl text-gray-600 max-w-2xl mx-auto">
                    Upload an image and watch AI seamlessly replace text while preserving the original style
                </p>
            </motion.div>

            <div
                {...rootProps}
                className={`relative w-full max-w-3xl h-[500px] rounded-3xl cursor-pointer transition-all duration-500 ${isDragActive
                    ? "bg-blue-100 border-blue-500 scale-[1.02]"
                    : "bg-white border-gray-300 hover:border-blue-400 hover:shadow-xl"
                    } border-2 border-dashed overflow-hidden group shadow-lg`}
            >
                <input {...getInputProps()} />

                <motion.div
                    whileHover={{ scale: 1.01 }}
                    whileTap={{ scale: 0.98 }}
                    className="absolute inset-0"
                >
                    {/* Animated gradient background */}
                    <div className="absolute inset-0 bg-gradient-to-br from-blue-50 via-cyan-50 to-blue-100 opacity-50 group-hover:opacity-70 transition-opacity duration-500" />

                    {/* Floating decorative elements */}
                    <motion.div
                        animate={{
                            y: [0, -15, 0],
                            rotate: [0, 5, 0],
                        }}
                        transition={{
                            duration: 4,
                            repeat: Infinity,
                            ease: "easeInOut",
                        }}
                        className="absolute top-10 right-10 opacity-20"
                    >
                        <FileImage className="w-20 h-20 text-blue-600" strokeWidth={1.5} />
                    </motion.div>
                    <motion.div
                        animate={{
                            y: [0, 15, 0],
                            rotate: [0, -5, 0],
                        }}
                        transition={{
                            duration: 5,
                            repeat: Infinity,
                            ease: "easeInOut",
                            delay: 1,
                        }}
                        className="absolute bottom-10 left-10 opacity-20"
                    >
                        <Sparkles className="w-16 h-16 text-cyan-600" strokeWidth={1.5} />
                    </motion.div>

                    <div className="relative z-10 flex flex-col items-center justify-center h-full p-12">
                        <motion.div
                            animate={{
                                scale: isDragActive ? 1.1 : 1,
                                rotate: isDragActive ? [0, -10, 10, -10, 0] : 0,
                            }}
                            transition={{ duration: 0.5 }}
                            className="w-28 h-28 mb-8 rounded-3xl bg-gradient-to-br from-blue-500 to-cyan-500 flex items-center justify-center shadow-2xl shadow-blue-500/40"
                        >
                            <Upload className="w-14 h-14 text-white" strokeWidth={2.5} />
                        </motion.div>

                        <h3 className="text-3xl font-bold text-gray-900 mb-3">
                            {isDragActive ? "Drop it here!" : "Upload Your Image"}
                        </h3>
                        <p className="text-gray-600 text-lg mb-8">
                            Drag and drop or click to browse
                        </p>

                        <div className="flex gap-3 text-sm text-gray-600 font-medium">
                            <span className="px-4 py-2 rounded-full bg-blue-100 text-blue-700">PNG</span>
                            <span className="px-4 py-2 rounded-full bg-blue-100 text-blue-700">JPG</span>
                            <span className="px-4 py-2 rounded-full bg-blue-100 text-blue-700">WEBP</span>
                        </div>
                    </div>
                </motion.div>
            </div>

            {/* Feature cards */}
            <motion.div
                initial={{ y: 50, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                transition={{ delay: 0.3, duration: 0.5 }}
                className="grid grid-cols-1 md:grid-cols-3 gap-6 mt-16 max-w-4xl w-full"
            >
                {[
                    {
                        icon: <Zap className="w-8 h-8" />,
                        title: "AI Detection",
                        desc: "Automatic text recognition in seconds"
                    },
                    {
                        icon: <Sparkles className="w-8 h-8" />,
                        title: "Style Match",
                        desc: "Preserves original fonts and colors"
                    },
                    {
                        icon: <Shield className="w-8 h-8" />,
                        title: "Secure Processing",
                        desc: "Your images stay private and safe"
                    },
                ].map((feature, idx) => (
                    <motion.div
                        key={idx}
                        whileHover={{ y: -5, scale: 1.02 }}
                        className="p-6 rounded-2xl bg-white border border-gray-200 shadow-md hover:shadow-xl transition-all"
                    >
                        <div className="w-14 h-14 rounded-xl bg-gradient-to-br from-blue-500 to-cyan-500 flex items-center justify-center text-white mb-4 shadow-lg shadow-blue-500/30">
                            {feature.icon}
                        </div>
                        <h4 className="text-gray-900 font-bold text-lg mb-2">{feature.title}</h4>
                        <p className="text-gray-600">{feature.desc}</p>
                    </motion.div>
                ))}
            </motion.div>
        </div>
    );
}