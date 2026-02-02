"use client";

import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Sparkles,
  Zap,
  Rocket,
  Shield,
  Download,
  Menu,
  X,
  ChevronRight,
  Image as ImageIcon,
  Edit3,
  Upload,
  Wand2,
  Layers,
  Globe
} from "lucide-react";
import ImageUploader from "./components/ImageUploader";
import TextDetectionCanvas from "./components/TextDetectionCanvas";
import EditPanel from "./components/EditPanel";
import ResultPreview from "./components/ResultPreview";

type AppState = "upload" | "detect" | "edit" | "result";

interface DetectedBox {
  id: string;
  text: string;
  confidence: number;
  bbox: { x: number; y: number; width: number; height: number };
}

export default function Home() {
  const [appState, setAppState] = useState<AppState>("upload");
  const [uploadedImage, setUploadedImage] = useState<string | null>(null);
  const [imageId, setImageId] = useState<string | null>(null);
  const [detectedBoxes, setDetectedBoxes] = useState<DetectedBox[]>([]);
  const [selectedBoxIds, setSelectedBoxIds] = useState<string[]>([]);
  const [history, setHistory] = useState<{ past: DetectedBox[][], future: DetectedBox[][] }>({ past: [], future: [] });
  const [resultUrl, setResultUrl] = useState<string | null>(null);
  const [isDetecting, setIsDetecting] = useState(false);
  const [detectionError, setDetectionError] = useState<string | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleImageUpload = async (file: File) => {
    const formData = new FormData();
    formData.append("image", file);

    try {
      const response = await fetch("/api/upload", {
        method: "POST",
        body: formData,
      });

      const data = await response.json();
      if (data.success) {
        setUploadedImage(data.imageUrl);
        setImageId(data.id);
        setAppState("detect");
      }
    } catch (error) {
      console.error("Upload failed:", error);
    }
  };

  const handleDetectText = async (retryCount = 0) => {
    if (!imageId) return;

    const MAX_RETRIES = 2;
    const TIMEOUT_MS = 120000;

    setIsDetecting(true);
    setDetectionError(null);

    console.log(`[Frontend] ========== STARTING DETECTION ==========`);
    console.log(`[Frontend] Image ID: ${imageId}`);
    console.log(`[Frontend] Attempt: ${retryCount + 1}/${MAX_RETRIES + 1}`);

    const controller = new AbortController();
    const timeout = setTimeout(() => {
      console.error(`[Frontend] ❌ Detection timeout after ${TIMEOUT_MS}ms`);
      controller.abort();
    }, TIMEOUT_MS);

    try {
      const requestStart = Date.now();
      console.log(`[Frontend] Sending detection request...`);

      const response = await fetch("/api/detect", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: imageId, useTesseract: true }),
        signal: controller.signal,
      });

      clearTimeout(timeout);

      const requestTime = Date.now() - requestStart;
      console.log(`[Frontend] Response received in ${requestTime}ms (${(requestTime / 1000).toFixed(1)}s)`);
      console.log(`[Frontend] Response status: ${response.status} ${response.statusText}`);

      if (!response.ok) {
        const errorText = await response.text();
        console.error(`[Frontend] ❌ Detection failed with status ${response.status}:`, errorText);
        throw new Error(`Detection failed: ${response.statusText}`);
      }

      const data = await response.json();
      console.log(`[Frontend] Response data:`, data);

      if (data.success) {
        if (data.boxes && data.boxes.length > 0) {
          console.log(`[Frontend] ✅ Detection successful! Found ${data.boxes.length} text boxes`);
          data.boxes.forEach((box: any, idx: number) => {
            console.log(`[Frontend] Box ${idx}: "${box.text}" (${Math.round(box.confidence * 100)}%)`);
          });

          setDetectedBoxes(data.boxes);
          console.log(`[Frontend] State transition: detect → edit`);
          setAppState("edit");
        } else {
          console.warn(`[Frontend] ⚠️  Detection completed but no text found`);
          setDetectionError("No text detected in the image. Please try a different image.");
        }
      } else {
        console.error(`[Frontend] ❌ Detection returned success=false:`, data.error);
        setDetectionError(data.error || "Detection failed");
      }

    } catch (error) {
      clearTimeout(timeout);

      if ((error as Error).name === 'AbortError') {
        console.error(`[Frontend] ⚠️  Detection aborted (timeout)`);

        if (retryCount < MAX_RETRIES) {
          console.log(`[Frontend] 🔄 Retrying detection (${retryCount + 1}/${MAX_RETRIES})...`);
          setDetectionError(`Detection timed out. Retrying... (${retryCount + 1}/${MAX_RETRIES})`);
          setTimeout(() => handleDetectText(retryCount + 1), 2000);
          return;
        } else {
          console.error(`[Frontend] ❌ Max retries reached. Giving up.`);
          setDetectionError("Detection timed out after multiple attempts. Your image may be too large or complex.");
        }
      } else {
        console.error(`[Frontend] ❌ Detection error:`, error);
        console.error(`[Frontend] Error message:`, (error as Error).message);
        console.error(`[Frontend] Error stack:`, (error as Error).stack);
        setDetectionError((error as Error).message);
      }
    } finally {
      setIsDetecting(false);
      console.log(`[Frontend] ========== DETECTION ENDED ==========`);
    }
  };

  const pushToHistory = (newBoxes: DetectedBox[]) => {
    setHistory(prev => ({
      past: [...prev.past, detectedBoxes],
      future: []
    }));
    setDetectedBoxes(newBoxes);
  };

  const undo = () => {
    if (history.past.length === 0) return;
    const previous = history.past[history.past.length - 1];
    const newPast = history.past.slice(0, history.past.length - 1);

    setHistory({
      past: newPast,
      future: [detectedBoxes, ...history.future]
    });
    setDetectedBoxes(previous);
  };

  const redo = () => {
    if (history.future.length === 0) return;
    const next = history.future[0];
    const newFuture = history.future.slice(1);

    setHistory({
      past: [...history.past, detectedBoxes],
      future: newFuture
    });
    setDetectedBoxes(next);
  };

  const handleEditText = async (newText: string, targetBoxIds?: string[]) => {
    const idsToEdit = targetBoxIds || selectedBoxIds;
    if (!imageId || idsToEdit.length === 0) return;

    try {
      const newBoxes = detectedBoxes.map(box =>
        idsToEdit.includes(box.id) ? { ...box, text: newText } : box
      );

      pushToHistory(newBoxes);

      // Send all boxes for batch processing
      const response = await fetch("/api/edit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          imageId,
          edits: idsToEdit.map(id => {
            const box = detectedBoxes.find(b => b.id === id);
            return {
              id: id,
              bbox: box?.bbox,
              newText: newText
            };
          })
        }),
      });

      const data = await response.json();
      if (data.success) {
        connectToJobEvents(data.jobId);
      }
    } catch (error) {
      console.error("Batch edit failed:", error);
    }
  };

  // Keyboard Shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (appState !== "edit") return;

      // Don't trigger shortcuts if user is typing in an input
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key === 'z') {
        if (e.shiftKey) redo();
        else undo();
      } else if ((e.ctrlKey || e.metaKey) && e.key === 'y') {
        redo();
      } else if (e.key === 'Escape') {
        setSelectedBoxIds([]);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [appState, detectedBoxes, history]);

  const connectToJobEvents = (jobId: string) => {
    console.log(`[Frontend] Connecting to real-time events for job: ${jobId}`);
    const eventSource = new EventSource(`/api/events/${jobId}`);

    eventSource.onmessage = (event) => {
      const data = JSON.parse(event.data);
      console.log(`[Frontend] Received real-time update:`, data);

      if (data.status === "completed") {
        setResultUrl(data.resultUrl);
        setAppState("result");
        eventSource.close();
      } else if (data.status === "failed") {
        eventSource.close();
        console.error("Job failed:", data.error);
        alert(`Transformation failed: ${data.error}`);
      }
    };

    eventSource.onerror = (error) => {
      console.error("EventSource failed:", error);
      eventSource.close();
      // Fallback to polling if SSE fails
      pollJobStatus(jobId);
    };
  };

  const pollJobStatus = async (jobId: string) => {
    const interval = setInterval(async () => {
      try {
        const response = await fetch(`/api/result/${jobId}`);
        const data = await response.json();

        if (data.status === "completed") {
          setResultUrl(data.imageUrl);
          setAppState("result");
          clearInterval(interval);
        } else if (data.status === "failed") {
          clearInterval(interval);
          console.error("Job failed:", data.error);
        }
      } catch (error) {
        console.error("Status check failed:", error);
      }
    }, 2000);
  };

  const resetApp = () => {
    setAppState("upload");
    setUploadedImage(null);
    setImageId(null);
    setDetectedBoxes([]);
    setSelectedBoxIds([]);
    setHistory({ past: [], future: [] });
    setResultUrl(null);
  };

  // Show hero landing page when in upload state
  if (appState === "upload") {
    return (
      <div className="relative min-h-screen bg-gradient-to-br from-blue-50 via-cyan-50 to-blue-100 overflow-hidden">
        {/* Animated background elements */}
        <div className="absolute inset-0 overflow-hidden pointer-events-none">
          <div className="absolute top-0 left-0 w-full h-96 bg-gradient-to-b from-blue-400/20 to-transparent blur-3xl" />
          <div className="absolute bottom-0 right-0 w-96 h-96 bg-gradient-to-tl from-cyan-400/20 to-transparent blur-3xl" />
        </div>

        {/* Announcement Banner */}
        <div className="relative bg-black text-white py-3 overflow-hidden z-10">
          <div className="flex whitespace-nowrap">
            <div className="animate-marquee flex items-center space-x-12 px-6">
              {Array(12).fill(null).map((_, i) => (
                <span key={i} className="inline-flex items-center font-medium text-sm tracking-wider">
                  <Sparkles className="w-4 h-4 mr-2 text-yellow-400" />
                  AI-POWERED TEXT TRANSFORMATION IS HERE: EDIT. DETECT. TRANSFORM.
                </span>
              ))}
            </div>
            <div className="animate-marquee flex items-center space-x-12 px-6" aria-hidden="true">
              {Array(12).fill(null).map((_, i) => (
                <span key={i} className="inline-flex items-center font-medium text-sm tracking-wider">
                  <Sparkles className="w-4 h-4 mr-2 text-yellow-400" />
                  AI-POWERED TEXT TRANSFORMATION IS HERE: EDIT. DETECT. TRANSFORM.
                </span>
              ))}
            </div>
          </div>
        </div>

        {/* Navigation */}
        <motion.header
          initial={{ y: -20, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          className="relative z-20 backdrop-blur-xl bg-white/70 border-b border-white/50 sticky top-0"
        >
          <div className="max-w-7xl mx-auto px-6 py-4">
            <div className="flex items-center justify-between">
              {/* Logo */}
              <motion.div
                whileHover={{ scale: 1.05 }}
                className="flex items-center gap-3 cursor-pointer"
              >
                <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-blue-500 to-cyan-500 flex items-center justify-center shadow-lg shadow-blue-500/30">
                  <Wand2 className="w-6 h-6 text-white" strokeWidth={2.5} />
                </div>
                <h1 className="text-2xl font-bold text-gray-900">
                  TextMorph
                </h1>
              </motion.div>

              {/* Desktop Navigation */}
              <nav className="hidden md:flex items-center gap-6">
                <a href="#features" className="text-gray-700 hover:text-blue-600 font-medium transition-colors">
                  Features
                </a>
                <a href="#how-it-works" className="text-gray-700 hover:text-blue-600 font-medium transition-colors">
                  How It Works
                </a>
                <a href="#security" className="text-gray-700 hover:text-blue-600 font-medium transition-colors">
                  Security
                </a>
                <a href="#download" className="text-gray-700 hover:text-blue-600 font-medium transition-colors">
                  Download
                </a>
              </nav>

              <div className="flex items-center gap-3">
                <motion.button
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  onClick={() => document.getElementById('upload-section')?.scrollIntoView({ behavior: 'smooth' })}
                  className="hidden md:block px-6 py-2.5 bg-black text-white rounded-full font-semibold hover:bg-gray-900 transition-colors"
                >
                  Launch App
                </motion.button>

                {/* Mobile menu button */}
                <button
                  onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
                  className="md:hidden p-2 rounded-lg hover:bg-gray-200/50 transition-colors"
                >
                  {mobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
                </button>
              </div>
            </div>

            {/* Mobile Menu */}
            <AnimatePresence>
              {mobileMenuOpen && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: "auto", opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  className="md:hidden pt-4 pb-2 overflow-hidden"
                >
                  <div className="flex flex-col gap-3">
                    <a href="#features" className="text-gray-700 hover:text-blue-600 font-medium py-2">Features</a>
                    <a href="#how-it-works" className="text-gray-700 hover:text-blue-600 font-medium py-2">How It Works</a>
                    <a href="#security" className="text-gray-700 hover:text-blue-600 font-medium py-2">Security</a>
                    <a href="#download" className="text-gray-700 hover:text-blue-600 font-medium py-2">Download</a>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </motion.header>

        {/* Hero Section */}
        <section className="relative z-10 max-w-7xl mx-auto px-6 pt-20 pb-32">
          <div className="text-center space-y-8">
            {/* Floating decorative icons */}
            <div className="absolute top-20 left-20 animate-float">
              <Rocket className="w-16 h-16 text-orange-500" strokeWidth={1.5} />
            </div>
            <div className="absolute top-40 right-32 animate-float-delayed">
              <Sparkles className="w-20 h-20 text-yellow-500" strokeWidth={1.5} />
            </div>
            <div className="absolute bottom-32 left-40 animate-float-slow">
              <Zap className="w-14 h-14 text-blue-500" strokeWidth={1.5} />
            </div>
            <div className="absolute bottom-20 right-20 animate-float">
              <Globe className="w-16 h-16 text-cyan-500" strokeWidth={1.5} />
            </div>

            {/* Main heading */}
            <motion.div
              initial={{ scale: 0.8, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ duration: 0.6 }}
            >
              <h1 className="text-[120px] md:text-[180px] lg:text-[220px] font-black leading-none tracking-tighter text-gray-900">
                TEXT
                <br />
                MORPH
              </h1>
            </motion.div>

            {/* Tagline */}
            <motion.p
              initial={{ y: 20, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ delay: 0.3 }}
              className="text-3xl md:text-4xl lg:text-5xl font-bold text-gray-900"
            >
              Your Words. Transformed.
            </motion.p>

            {/* CTA Buttons */}
            <motion.div
              initial={{ y: 20, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ delay: 0.5 }}
              className="flex flex-col sm:flex-row items-center justify-center gap-4 pt-8"
            >
              <motion.button
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
                onClick={() => document.getElementById('upload-section')?.scrollIntoView({ behavior: 'smooth' })}
                className="px-8 py-4 bg-black text-white rounded-full font-bold text-lg hover:bg-gray-900 transition-colors flex items-center gap-2 shadow-xl shadow-gray-900/30"
              >
                Launch Web App
                <ChevronRight className="w-5 h-5" />
              </motion.button>
              <motion.button
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
                className="px-8 py-4 bg-white border-2 border-gray-900 text-gray-900 rounded-full font-bold text-lg hover:bg-gray-50 transition-colors flex items-center gap-2 shadow-xl"
              >
                <Download className="w-5 h-5" />
                Download Extension
              </motion.button>
            </motion.div>

            <motion.p
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.7 }}
              className="text-gray-600 pt-4"
            >
              Available on all devices
            </motion.p>
          </div>
        </section>

        {/* Features Section */}
        <section id="features" className="relative z-10 max-w-7xl mx-auto px-6 py-20">
          <motion.div
            initial={{ opacity: 0, y: 30 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="grid md:grid-cols-3 gap-8"
          >
            {[
              {
                icon: <Zap className="w-8 h-8" />,
                title: "Lightning Fast",
                description: "AI-powered text detection in seconds. No waiting around."
              },
              {
                icon: <Shield className="w-8 h-8" />,
                title: "Secure & Private",
                description: "Your images stay private. We don't store or share your data."
              },
              {
                icon: <Layers className="w-8 h-8" />,
                title: "Style Preserving",
                description: "Maintains original fonts, sizes, and colors perfectly."
              }
            ].map((feature, idx) => (
              <motion.div
                key={idx}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: idx * 0.1 }}
                whileHover={{ scale: 1.05, y: -5 }}
                className="p-8 rounded-3xl bg-white/80 backdrop-blur-xl border border-gray-200/50 shadow-xl hover:shadow-2xl transition-all cursor-pointer"
              >
                <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-blue-500 to-cyan-500 flex items-center justify-center text-white mb-6 shadow-lg shadow-blue-500/30">
                  {feature.icon}
                </div>
                <h3 className="text-2xl font-bold text-gray-900 mb-3">{feature.title}</h3>
                <p className="text-gray-600 text-lg leading-relaxed">{feature.description}</p>
              </motion.div>
            ))}
          </motion.div>
        </section>

        {/* How It Works Section */}
        <section id="how-it-works" className="relative z-10 max-w-5xl mx-auto px-6 py-20">
          <motion.div
            initial={{ opacity: 0, y: 30 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="text-center mb-16"
          >
            <h2 className="text-5xl md:text-6xl font-black text-gray-900 mb-4">
              Simple, Direct Execution
            </h2>
            <p className="text-xl text-gray-600">
              Transform your images in three easy steps
            </p>
          </motion.div>

          <div className="space-y-8">
            {[
              { icon: <Upload className="w-10 h-10" />, step: "1", title: "Upload Your Image", desc: "Drop any image with text you want to modify" },
              { icon: <ImageIcon className="w-10 h-10" />, step: "2", title: "Detect Text", desc: "Our AI instantly finds all text in your image" },
              { icon: <Edit3 className="w-10 h-10" />, step: "3", title: "Edit & Download", desc: "Change the text and download your result" }
            ].map((item, idx) => (
              <motion.div
                key={idx}
                initial={{ opacity: 0, x: -30 }}
                whileInView={{ opacity: 1, x: 0 }}
                viewport={{ once: true }}
                transition={{ delay: idx * 0.15 }}
                className="flex items-center gap-6 p-6 rounded-2xl bg-white/70 backdrop-blur-xl border border-gray-200/50 hover:bg-white/90 transition-all"
              >
                <div className="flex-shrink-0 w-16 h-16 rounded-2xl bg-gradient-to-br from-blue-500 to-cyan-500 flex items-center justify-center text-white font-black text-2xl shadow-lg shadow-blue-500/30">
                  {item.step}
                </div>
                <div className="flex-shrink-0 text-blue-600">
                  {item.icon}
                </div>
                <div>
                  <h3 className="text-2xl font-bold text-gray-900 mb-1">{item.title}</h3>
                  <p className="text-gray-600 text-lg">{item.desc}</p>
                </div>
              </motion.div>
            ))}
          </div>
        </section>

        {/* Upload Section */}
        <section id="upload-section" className="relative z-10 max-w-4xl mx-auto px-6 py-20">
          <motion.div
            initial={{ opacity: 0, y: 30 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
          >
            <ImageUploader onUpload={handleImageUpload} />
          </motion.div>
        </section>

        {/* Footer */}
        <footer className="relative z-10 border-t border-gray-200/50 bg-white/50 backdrop-blur-xl mt-20">
          <div className="max-w-7xl mx-auto px-6 py-12">
            <div className="flex flex-col md:flex-row justify-between items-center gap-6">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-blue-500 to-cyan-500 flex items-center justify-center">
                  <Wand2 className="w-6 h-6 text-white" strokeWidth={2.5} />
                </div>
                <span className="font-bold text-xl text-gray-900">TextMorph</span>
              </div>
              <div className="flex gap-8 text-gray-600">
                <a href="#" className="hover:text-blue-600 transition-colors">Privacy</a>
                <a href="#" className="hover:text-blue-600 transition-colors">Terms</a>
                <a href="#" className="hover:text-blue-600 transition-colors">Support</a>
              </div>
              <p className="text-gray-500 text-sm">
                © 2025 TextMorph. All rights reserved.
              </p>
            </div>
          </div>
        </footer>
      </div>
    );
  }

  // App interface for detect, edit, and result states
  return (
    <div className="relative min-h-screen bg-gradient-to-br from-blue-50 via-cyan-50 to-blue-100 overflow-hidden">
      {/* Animated background elements */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute top-0 left-0 w-full h-96 bg-gradient-to-b from-blue-400/20 to-transparent blur-3xl" />
        <div className="absolute bottom-0 right-0 w-96 h-96 bg-gradient-to-tl from-cyan-400/20 to-transparent blur-3xl" />
      </div>

      {/* Announcement Banner */}
      <div className="relative bg-black text-white py-3 overflow-hidden z-10">
        <div className="flex whitespace-nowrap">
          <div className="animate-marquee flex items-center space-x-12 px-6">
            {Array(12).fill(null).map((_, i) => (
              <span key={i} className="inline-flex items-center font-medium text-sm tracking-wider">
                <Sparkles className="w-4 h-4 mr-2 text-yellow-400" />
                AI-POWERED TEXT TRANSFORMATION: EDIT. DETECT. TRANSFORM.
              </span>
            ))}
          </div>
          <div className="animate-marquee flex items-center space-x-12 px-6" aria-hidden="true">
            {Array(12).fill(null).map((_, i) => (
              <span key={i} className="inline-flex items-center font-medium text-sm tracking-wider">
                <Sparkles className="w-4 h-4 mr-2 text-yellow-400" />
                AI-POWERED TEXT TRANSFORMATION: EDIT. DETECT. TRANSFORM.
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* Header */}
      <motion.header
        initial={{ y: -20, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        className="relative z-20 backdrop-blur-xl bg-white/70 border-b border-white/50 sticky top-0"
      >
        <div className="max-w-7xl mx-auto px-6 py-4">
          <div className="flex items-center justify-between">
            <motion.div
              whileHover={{ scale: 1.05 }}
              className="flex items-center gap-3 cursor-pointer"
              onClick={resetApp}
            >
              <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-blue-500 to-cyan-500 flex items-center justify-center shadow-lg shadow-blue-500/30">
                <Wand2 className="w-6 h-6 text-white" strokeWidth={2.5} />
              </div>
              <h1 className="text-2xl font-bold text-gray-900">
                TextMorph
              </h1>
            </motion.div>

            <div className="flex items-center gap-4">
              <div className="flex gap-2">
                {["upload", "detect", "edit", "result"].map((state, idx) => (
                  <div
                    key={state}
                    className={`w-2 h-2 rounded-full transition-all duration-500 ${appState === state
                      ? "bg-blue-500 w-8"
                      : idx < ["upload", "detect", "edit", "result"].indexOf(appState)
                        ? "bg-blue-500/50"
                        : "bg-gray-300"
                      }`}
                  />
                ))}
              </div>
            </div>
          </div>
        </div>
      </motion.header>

      {/* Main Content */}
      <main className="relative z-10 max-w-7xl mx-auto px-6 py-12">
        <AnimatePresence mode="wait">
          {appState === "detect" && uploadedImage && (
            <motion.div
              key="detect"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              transition={{ duration: 0.5 }}
            >
              <TextDetectionCanvas
                imageUrl={uploadedImage}
                onDetect={handleDetectText}
                isDetecting={isDetecting}
                detectionError={detectionError}
              />
            </motion.div>
          )}

          {appState === "edit" && (
            <motion.div
              key="edit"
              initial={{ opacity: 0, x: 100 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -100 }}
              transition={{ duration: 0.5 }}
            >
              <EditPanel
                imageUrl={uploadedImage!}
                boxes={detectedBoxes}
                selectedBoxIds={selectedBoxIds}
                onSelectBoxIds={setSelectedBoxIds}
                onEdit={handleEditText}
                onUndo={undo}
                onRedo={redo}
                canUndo={history.past.length > 0}
                canRedo={history.future.length > 0}
              />
            </motion.div>
          )}

          {appState === "result" && resultUrl && (
            <motion.div
              key="result"
              initial={{ opacity: 0, scale: 0.8 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.8 }}
              transition={{ duration: 0.5 }}
            >
              <ResultPreview
                originalUrl={uploadedImage!}
                resultUrl={resultUrl}
                onReset={resetApp}
              />
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      {/* Floating Action Button */}
      <motion.button
        initial={{ scale: 0 }}
        animate={{ scale: 1 }}
        whileHover={{ scale: 1.1 }}
        whileTap={{ scale: 0.95 }}
        onClick={resetApp}
        className="fixed bottom-8 right-8 w-14 h-14 rounded-full bg-gradient-to-br from-blue-500 to-cyan-500 shadow-2xl shadow-blue-500/50 flex items-center justify-center text-white z-50 hover:shadow-blue-500/70 transition-shadow"
      >
        <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
        </svg>
      </motion.button>

      {/* Footer for non-upload states */}
      <footer className="relative z-10 border-t border-gray-200/50 bg-white/50 backdrop-blur-xl mt-20">
        <div className="max-w-7xl mx-auto px-6 py-8">
          <div className="flex flex-col md:flex-row justify-between items-center gap-4">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-blue-500 to-cyan-500 flex items-center justify-center">
                <Wand2 className="w-5 h-5 text-white" strokeWidth={2.5} />
              </div>
              <span className="font-bold text-lg text-gray-900">TextMorph</span>
            </div>
            <p className="text-gray-500 text-sm">
              © 2025 TextMorph. All rights reserved.
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
}
