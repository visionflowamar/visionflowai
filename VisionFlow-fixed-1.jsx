import { useState, useEffect, useRef, useCallback } from "react";

// ─── Claude API ────────────────────────────────────────────────────────────────
async function callClaude(systemPrompt, userPrompt, onChunk) {
  const response = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: "claude-sonnet-4-20250514",
      max_tokens: 1000,
      stream: true,
      system: systemPrompt,
      messages: [{ role: "user", content: userPrompt }],
    }),
  });

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop();
    for (const line of lines) {
      if (!line.startsWith("data: ")) continue;
      const data = line.slice(6).trim();
      if (data === "[DONE]") return;
      try {
        const parsed = JSON.parse(data);
        const chunk = parsed?.delta?.text || parsed?.content?.[0]?.text || "";
        if (chunk) onChunk(chunk);
      } catch {}
    }
  }
  // Flush any remaining buffered data after stream ends
  if (buffer && buffer.startsWith("data: ")) {
    const data = buffer.slice(6).trim();
    if (data && data !== "[DONE]") {
      try {
        const parsed = JSON.parse(data);
        const chunk = parsed?.delta?.text || parsed?.content?.[0]?.text || "";
        if (chunk) onChunk(chunk);
      } catch {}
    }
  }
}

// ─── System Prompts ────────────────────────────────────────────────────────────
const SCRIPT_SYSTEM = `You are VisionFlow's AI video director. When given a script, produce a structured VIDEO PRODUCTION PLAN in this exact format:

🎬 VIDEO OVERVIEW
• Duration: [estimate]
• Style: [cinematic style]
• Mood: [mood/tone]

🎭 SCENES
Scene 1 – [Title]
Visual: [what appears on screen]
Avatar: [what AI avatar says/does]
Voiceover: [narration text]
Duration: [seconds]

Scene 2 – [Title]
Visual: [description]
Avatar: [action]
Voiceover: [text]
Duration: [seconds]

[Continue for all scenes, max 5]

🎵 AUDIO
• Background Music: [genre/style]
• Sound FX: [key effects]

📱 EXPORT RECOMMENDATION
• Best Platform: [TikTok/Reels/YouTube]
• Aspect Ratio: [ratio]
• Resolution: 4K recommended

Keep it practical, creative, and production-ready.`;

const TEXT_SYSTEM = `You are VisionFlow's AI creative director for short-form social video. When given a video idea, produce a VIRAL VIDEO BLUEPRINT in this format:

⚡ VIDEO CONCEPT
• Hook (first 3s): [attention-grabbing opening]
• Core Message: [main idea]
• Call to Action: [ending CTA]

🎥 SHOT LIST
Shot 1: [visual description] – [duration]s
Shot 2: [visual description] – [duration]s
Shot 3: [visual description] – [duration]s
[up to 6 shots]

✍️ ON-SCREEN TEXT
• Opening title: [text]
• Key captions: [list]
• Closing text: [text]

🎨 VISUAL STYLE
• Color palette: [colors]
• Transitions: [style]
• Filters: [look]

📊 VIRALITY FACTORS
• Trending angle: [why this will perform]
• Best posting time: [when]
• Hashtags: [5 relevant tags]

Make it punchy, platform-native, and optimized for maximum engagement.`;

const ASSISTANT_SYSTEM = `You are VisionFlow's embedded AI creative assistant. Give ONE concise, actionable video improvement tip. 
Format: Start with a relevant emoji, then a bold insight (max 2 sentences). Be specific, data-driven, and creative. 
Topics: retention tactics, audio sync, color grading, algorithm insights, hook optimization, caption placement.
Keep it under 30 words. Be direct and inspiring.`;

// ─── Constants ─────────────────────────────────────────────────────────────────
const NAV_ITEMS = [
  { id: "home", icon: "⬡", label: "Home" },
  { id: "create", icon: "✦", label: "Create" },
  { id: "projects", icon: "◈", label: "Projects" },
  { id: "templates", icon: "⊞", label: "Templates" },
  { id: "profile", icon: "◎", label: "Profile" },
];

const FEATURES = [
  { id: "photo", icon: "⬡", label: "Photo → Video", color: "#00FFD1", desc: "Animate any image into cinematic motion", bg: "linear-gradient(135deg,#00FFD1,#0057FF)" },
  { id: "script", icon: "✦", label: "Script → Video", color: "#FF6BFF", desc: "Turn scripts into full AI avatar videos", bg: "linear-gradient(135deg,#FF6BFF,#8B00FF)", aiPowered: true },
  { id: "text", icon: "◈", label: "Text → Video", color: "#FFD600", desc: "Ideas to social-ready shorts instantly", bg: "linear-gradient(135deg,#FFD600,#FF4400)", aiPowered: true },
  { id: "translate", icon: "◎", label: "Translate & Dub", color: "#00BFFF", desc: "Multi-language lip-sync in seconds", bg: "linear-gradient(135deg,#00BFFF,#005FFF)" },
  { id: "voice", icon: "⟡", label: "Voice Clone", color: "#FF3CAC", desc: "Your voice, powered by AI", bg: "linear-gradient(135deg,#FF3CAC,#784BA0)" },
  { id: "captions", icon: "≋", label: "Auto Captions", color: "#00FF94", desc: "Smart subtitles in any language", bg: "linear-gradient(135deg,#00FF94,#00B3B3)" },
];

const TEMPLATES = [
  { label: "Ads", emoji: "📣", color: "#FF6BFF" },
  { label: "Story", emoji: "📖", color: "#00FFD1" },
  { label: "Edu", emoji: "🎓", color: "#FFD600" },
  { label: "Business", emoji: "💼", color: "#00BFFF" },
  { label: "Reels", emoji: "🎬", color: "#FF3CAC" },
  { label: "Shorts", emoji: "⚡", color: "#00FF94" },
];

const RECENT_PROJECTS = [
  { title: "Product Launch Ad", duration: "0:32", type: "Script → Video", thumb: "#FF6BFF" },
  { title: "Travel Reel", duration: "0:15", type: "Photo → Video", thumb: "#00FFD1" },
  { title: "Podcast Teaser", duration: "0:58", type: "Voice Clone", thumb: "#FFD600" },
];

// ─── Helpers ───────────────────────────────────────────────────────────────────
function Orb({ color, size, style }) {
  return (
    <div style={{
      width: size, height: size, borderRadius: "50%",
      background: color, filter: `blur(${size * 0.55}px)`,
      opacity: 0.18, position: "absolute", pointerEvents: "none", ...style,
    }} />
  );
}

function FeatureCard({ f, onClick }) {
  const [hov, setHov] = useState(false);
  return (
    <div
      onClick={() => onClick(f.id)}
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => setHov(false)}
      style={{
        background: hov ? "rgba(255,255,255,0.08)" : "rgba(255,255,255,0.03)",
        border: `1px solid ${hov ? f.color + "66" : "rgba(255,255,255,0.07)"}`,
        borderRadius: 20, padding: "18px 14px 14px",
        cursor: "pointer", transition: "all 0.28s cubic-bezier(.4,0,.2,1)",
        transform: hov ? "translateY(-3px) scale(1.025)" : "none",
        boxShadow: hov ? `0 8px 36px ${f.color}25` : "none",
        position: "relative", overflow: "hidden",
        flex: "1 1 calc(50% - 6px)", minWidth: 0,
      }}
    >
      {hov && <div style={{ position: "absolute", inset: 0, background: f.bg, opacity: 0.07, borderRadius: 20, pointerEvents: "none" }} />}
      <div style={{
        width: 38, height: 38, borderRadius: 12, background: f.bg,
        display: "flex", alignItems: "center", justifyContent: "center",
        fontSize: 18, marginBottom: 10, boxShadow: `0 4px 16px ${f.color}44`,
      }}>{f.icon}</div>
      <div style={{ fontSize: 12.5, fontWeight: 700, color: "#F0F0FF", letterSpacing: "0.02em", marginBottom: 4 }}>{f.label}</div>
      <div style={{ fontSize: 10.5, color: "rgba(200,200,255,0.5)", lineHeight: 1.4 }}>{f.desc}</div>
      {f.aiPowered && (
        <div style={{
          position: "absolute", top: 10, right: 10,
          padding: "2px 7px", borderRadius: 6,
          background: "rgba(0,255,209,0.12)", border: "1px solid rgba(0,255,209,0.25)",
          fontSize: 7.5, color: "#00FFD1", fontWeight: 800, letterSpacing: "0.08em",
        }}>AI</div>
      )}
    </div>
  );
}

// ─── AI Assistant (LIVE) ───────────────────────────────────────────────────────
function AIAssistant({ visible }) {
  const [tip, setTip] = useState("Tap ↻ to get a live AI creative tip for your next video.");
  const [loading, setLoading] = useState(false);

  const fetchTip = useCallback(async () => {
    if (loading) return;
    setLoading(true);
    setTip("");
    const contexts = [
      "I just finished editing a product launch video for Instagram Reels.",
      "I'm creating an educational video about blockchain for YouTube.",
      "I made a travel vlog and want more views on TikTok.",
      "I'm producing a podcast teaser clip for social media.",
      "I created a business explainer video for LinkedIn.",
    ];
    const ctx = contexts[Math.floor(Math.random() * contexts.length)];
    try {
      await callClaude(ASSISTANT_SYSTEM, ctx, (chunk) => {
        setTip(prev => prev + chunk);
      });
    } catch {
      setTip("🎯 Add a strong hook in the first 2 seconds — 70% of viewers decide to stay or scroll within that window.");
    }
    setLoading(false);
  }, [loading]);

  if (!visible) return null;

  return (
    <div style={{
      position: "absolute", bottom: 90, left: 12, right: 12,
      background: "linear-gradient(135deg,rgba(0,255,209,0.12),rgba(0,87,255,0.12))",
      border: "1px solid rgba(0,255,209,0.25)", borderRadius: 18,
      padding: "12px 14px", display: "flex", alignItems: "flex-start",
      gap: 10, backdropFilter: "blur(12px)", zIndex: 40,
    }}>
      <div style={{
        width: 32, height: 32, borderRadius: 10,
        background: loading ? "rgba(0,255,209,0.15)" : "linear-gradient(135deg,#00FFD1,#0057FF)",
        display: "flex", alignItems: "center", justifyContent: "center",
        fontSize: 15, flexShrink: 0, transition: "background 0.3s",
        animation: loading ? "pulse 1s ease-in-out infinite" : "none",
      }}>✦</div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 9.5, color: "#00FFD1", fontWeight: 700, letterSpacing: "0.1em", marginBottom: 4 }}>
          AI ASSISTANT {loading && "· LIVE"}
        </div>
        <div style={{ fontSize: 11.5, color: "rgba(240,240,255,0.85)", lineHeight: 1.55, minHeight: 16 }}>
          {tip || " "}
          {loading && <span style={{ color: "#00FFD1", animation: "pulse 0.8s ease-in-out infinite" }}>▌</span>}
        </div>
      </div>
      <div onClick={fetchTip} style={{
        fontSize: 14, color: "#00FFD1", cursor: loading ? "default" : "pointer",
        opacity: loading ? 0.3 : 1, flexShrink: 0, paddingTop: 2,
        transition: "opacity 0.2s",
      }}>↻</div>
    </div>
  );
}

// ─── Create Modal (LIVE AI) ────────────────────────────────────────────────────
function CreateModal({ feature, onClose, onOpen }) {
  const [input, setInput] = useState("");
  const [style, setStyle] = useState("Cinematic");
  const [quality, setQuality] = useState("4K");
  const [generating, setGenerating] = useState(false);
  const [output, setOutput] = useState("");
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);

  const handleCopy = useCallback(() => {
    if (!output) return;
    navigator.clipboard.writeText(output).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  }, [output]);
  const outputRef = useRef(null);

  const f = FEATURES.find(x => x.id === feature) || FEATURES[0];
  const isAI = f.aiPowered;

  useEffect(() => { onOpen?.(); }, []);

  const placeholders = {
    script: "Paste your script here...\n\nExample:\nHey everyone! Today I'm revealing my top 5 productivity hacks. First is the Pomodoro technique — 25 minutes focus, 5 minutes rest...",
    text: "Describe your video idea...\n\nExample: A 30-second Instagram Reel showing a messy desk transforming into a clean, aesthetic workspace with satisfying transitions.",
    photo: "Upload an image to animate into video",
    translate: "Paste video URL or describe content to translate & dub...",
    voice: "Enter text to generate with your cloned voice...",
    captions: "Enter transcript for smart auto-captions...",
  };

  const handleGenerate = async () => {
    if (!input.trim() && feature !== "photo") {
      setError("Please enter some content to generate from.");
      return;
    }
    setGenerating(true);
    setOutput("");
    setError("");
    setCopied(false);

    if (isAI) {
      try {
        const sys = feature === "script" ? SCRIPT_SYSTEM : TEXT_SYSTEM;
        const prompt = feature === "script"
          ? `Create a video production plan for this script (style: ${style}):\n\n${input}`
          : `Create a viral video blueprint (style: ${style}, quality: ${quality}):\n\n${input}`;
        await callClaude(sys, prompt, (chunk) => {
          setOutput(prev => prev + chunk);
          if (outputRef.current) outputRef.current.scrollTop = outputRef.current.scrollHeight;
        });
        setDone(true);
      } catch {
        setError("Connection issue. Please try again.");
        setGenerating(false);
        return;
      }
    } else {
      await new Promise(r => setTimeout(r, 2200));
      setDone(true);
    }
    setGenerating(false);
  };

  const reset = () => { setDone(false); setOutput(""); setInput(""); setError(""); };

  return (
    <div style={{
      position: "absolute", inset: 0,
      background: "rgba(5,5,18,0.97)", backdropFilter: "blur(16px)",
      zIndex: 100, display: "flex", flexDirection: "column", borderRadius: 36,
    }}>
      {/* Header */}
      <div style={{ padding: "20px 20px 0", display: "flex", alignItems: "center", gap: 12, flexShrink: 0 }}>
        <div onClick={onClose} style={{
          width: 34, height: 34, borderRadius: 10, background: "rgba(255,255,255,0.07)",
          display: "flex", alignItems: "center", justifyContent: "center",
          cursor: "pointer", fontSize: 16, color: "rgba(255,255,255,0.6)",
        }}>←</div>
        <div style={{ flex: 1 }}>
          <div style={{ fontSize: 13, fontWeight: 800, color: "#F0F0FF" }}>{f.label}</div>
          <div style={{ fontSize: 10, color: "rgba(200,200,255,0.45)" }}>
            {isAI ? "Powered by Claude AI · Streaming" : f.desc}
          </div>
        </div>
        {isAI && (
          <div style={{
            padding: "3px 9px", borderRadius: 8,
            background: "rgba(0,255,209,0.12)", border: "1px solid rgba(0,255,209,0.3)",
            fontSize: 9, color: "#00FFD1", fontWeight: 800, letterSpacing: "0.1em",
          }}>LIVE AI</div>
        )}
      </div>

      <div style={{ flex: 1, overflowY: "auto", padding: "14px 20px 20px", display: "flex", flexDirection: "column", gap: 11 }}>

        {/* Input area */}
        {!done && (
          <>
            <div style={{
              background: "rgba(255,255,255,0.03)",
              border: `1px solid ${generating ? f.color + "55" : "rgba(255,255,255,0.08)"}`,
              borderRadius: 18, padding: 14, transition: "border 0.3s",
            }}>
              {feature === "photo" ? (
                <div style={{
                  minHeight: 100, border: "2px dashed rgba(0,255,209,0.2)", borderRadius: 14,
                  display: "flex", flexDirection: "column", alignItems: "center",
                  justifyContent: "center", gap: 8, cursor: "pointer", padding: 20,
                }}>
                  <div style={{ fontSize: 30 }}>📸</div>
                  <div style={{ fontSize: 11, color: "rgba(200,200,255,0.5)", textAlign: "center" }}>
                    Tap to upload image<br /><span style={{ color: "#00FFD1", fontSize: 10 }}>JPG, PNG, HEIC</span>
                  </div>
                </div>
              ) : (
                <textarea
                  value={input}
                  onChange={e => { setInput(e.target.value); setError(""); }}
                  placeholder={placeholders[feature]}
                  spellCheck={false}
                  style={{
                    background: "transparent", border: "none", outline: "none",
                    color: "#F0F0FF", fontSize: 11.5, lineHeight: 1.7,
                    resize: "none", fontFamily: "inherit", width: "100%", minHeight: 100,
                  }}
                />
              )}
            </div>

            {/* Style */}
            <div>
              <div style={{ fontSize: 9.5, color: "rgba(200,200,255,0.4)", letterSpacing: "0.1em", fontWeight: 700, marginBottom: 8 }}>STYLE</div>
              <div style={{ display: "flex", gap: 7, flexWrap: "wrap" }}>
                {["Cinematic", "Viral", "Clean", "Dramatic", "Minimal"].map(s => (
                  <div key={s} onClick={() => setStyle(s)} style={{
                    padding: "5px 12px", borderRadius: 20, cursor: "pointer",
                    border: `1px solid ${style === s ? f.color : "rgba(255,255,255,0.1)"}`,
                    background: style === s ? f.color + "18" : "transparent",
                    fontSize: 10.5, color: style === s ? f.color : "rgba(200,200,255,0.5)",
                    fontWeight: style === s ? 700 : 400, transition: "all 0.2s",
                  }}>{s}</div>
                ))}
              </div>
            </div>

            {/* Quality */}
            <div style={{ display: "flex", gap: 8 }}>
              {["HD", "4K"].map(q => (
                <div key={q} onClick={() => setQuality(q)} style={{
                  flex: 1, padding: "9px", borderRadius: 13, textAlign: "center", cursor: "pointer",
                  border: `1px solid ${quality === q ? f.color : "rgba(255,255,255,0.1)"}`,
                  background: quality === q ? f.color + "15" : "rgba(255,255,255,0.03)",
                  fontSize: 11.5, color: quality === q ? f.color : "rgba(200,200,255,0.4)",
                  fontWeight: quality === q ? 800 : 400, transition: "all 0.2s",
                }}>{q} Export</div>
              ))}
            </div>

            {error && (
              <div style={{
                padding: "9px 13px", borderRadius: 11,
                background: "rgba(255,60,60,0.08)", border: "1px solid rgba(255,100,100,0.2)",
                fontSize: 11, color: "#FF8080",
              }}>{error}</div>
            )}

            <div onClick={generating ? undefined : handleGenerate} style={{
              background: generating ? "rgba(255,255,255,0.05)" : f.bg,
              borderRadius: 16, padding: "14px", textAlign: "center",
              cursor: generating ? "default" : "pointer",
              fontSize: 13, fontWeight: 800,
              color: generating ? "rgba(255,255,255,0.35)" : "#fff",
              letterSpacing: "0.06em",
              boxShadow: generating ? "none" : `0 4px 24px ${f.color}40`,
              transition: "all 0.3s",
            }}>
              {generating ? (
                <span style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 8 }}>
                  <span style={{
                    display: "inline-block", width: 13, height: 13,
                    border: "2px solid rgba(255,255,255,0.12)",
                    borderTopColor: f.color, borderRadius: "50%",
                    animation: "spin 0.7s linear infinite",
                  }} />
                  {isAI ? "Claude is writing…" : "Processing…"}
                </span>
              ) : "✦ Generate with AI"}
            </div>
          </>
        )}

        {/* Streaming Output */}
        {(generating || done) && isAI && output && (
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <div style={{
              fontSize: 9.5, color: f.color, fontWeight: 700, letterSpacing: "0.1em",
              display: "flex", alignItems: "center", gap: 6,
            }}>
              <span style={{
                display: "inline-block", width: 6, height: 6, borderRadius: "50%",
                background: f.color, boxShadow: `0 0 8px ${f.color}`,
                animation: generating ? "pulse 1s ease-in-out infinite" : "none",
              }} />
              {generating ? "STREAMING FROM CLAUDE AI" : "AI GENERATION COMPLETE"}
            </div>

            <div ref={outputRef} style={{
              background: "rgba(255,255,255,0.03)",
              border: `1px solid ${f.color}22`,
              borderRadius: 16, padding: "14px",
              maxHeight: 270, overflowY: "auto",
              fontSize: 11.5, color: "rgba(230,230,255,0.88)",
              lineHeight: 1.8, whiteSpace: "pre-wrap", fontFamily: "inherit",
              position: "relative",
            }}>
              {output}
              {generating && <span style={{ color: f.color, animation: "pulse 0.8s ease-in-out infinite" }}>▌</span>}
              {output && (
                <div onClick={handleCopy} style={{
                  position: "sticky", bottom: 0, float: "right",
                  marginTop: 8,
                  padding: "4px 10px", borderRadius: 8,
                  background: copied ? "rgba(0,255,180,0.18)" : "rgba(255,255,255,0.07)",
                  border: `1px solid ${copied ? "#00FFD1" : "rgba(255,255,255,0.12)"}`,
                  fontSize: 10, fontWeight: 700,
                  color: copied ? "#00FFD1" : "rgba(200,200,255,0.6)",
                  cursor: "pointer", transition: "all 0.2s",
                  userSelect: "none",
                }}>
                  {copied ? "✓ Copied!" : "⎘ Copy"}
                </div>
              )}
            </div>

            {done && (
              <>
                <div style={{ display: "flex", gap: 8 }}>
                  {["💾 Save", "📤 Share", "☁️ Cloud"].map(a => (
                    <div key={a} style={{
                      flex: 1, padding: "10px", borderRadius: 12,
                      background: "rgba(255,255,255,0.04)",
                      border: "1px solid rgba(255,255,255,0.08)",
                      textAlign: "center", fontSize: 10.5,
                      color: "rgba(200,200,255,0.7)", cursor: "pointer",
                    }}>{a}</div>
                  ))}
                </div>
                <div onClick={reset} style={{
                  padding: "11px", borderRadius: 13, textAlign: "center",
                  border: `1px solid ${f.color}44`, cursor: "pointer",
                  fontSize: 12, color: f.color, fontWeight: 700,
                  background: f.color + "0D",
                }}>✦ Generate Another</div>
              </>
            )}
          </div>
        )}

        {/* Non-AI done */}
        {done && !isAI && (
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <div style={{
              height: 150, background: "rgba(255,255,255,0.03)",
              border: `1px solid ${f.color}22`, borderRadius: 18,
              display: "flex", flexDirection: "column",
              alignItems: "center", justifyContent: "center", gap: 8,
              position: "relative", overflow: "hidden",
            }}>
              <div style={{ position: "absolute", inset: 0, background: f.bg, opacity: 0.07 }} />
              <div style={{ fontSize: 34 }}>🎬</div>
              <div style={{ fontSize: 13, fontWeight: 700, color: f.color }}>Video Ready!</div>
              <div style={{ fontSize: 10.5, color: "rgba(200,200,255,0.5)" }}>{quality} · {style} · AI Generated</div>
              <div style={{
                width: 40, height: 40, borderRadius: "50%", background: f.bg,
                display: "flex", alignItems: "center", justifyContent: "center",
                fontSize: 17, cursor: "pointer", boxShadow: `0 0 20px ${f.color}55`,
              }}>▶</div>
            </div>
            <div style={{ display: "flex", gap: 8 }}>
              {["💾 Save", "📤 Share", "☁️ Cloud"].map(a => (
                <div key={a} style={{
                  flex: 1, padding: "10px", borderRadius: 12,
                  background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.08)",
                  textAlign: "center", fontSize: 10.5, color: "rgba(200,200,255,0.7)", cursor: "pointer",
                }}>{a}</div>
              ))}
            </div>
          </div>
        )}
      </div>

    </div>
  );
}

// ─── Screens ───────────────────────────────────────────────────────────────────
function HomeScreen({ onFeatureClick, aiVisible, setAiVisible }) {
  return (
    <div style={{ flex: 1, overflowY: "auto", padding: "0 0 100px" }}>
      <div style={{ padding: "20px 18px 0", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <div>
          <div style={{ fontSize: 10, letterSpacing: "0.15em", color: "#00FFD1", fontWeight: 800, marginBottom: 3 }}>GOOD MORNING</div>
          <div style={{ fontSize: 20, fontWeight: 900, color: "#F0F0FF", letterSpacing: "-0.02em" }}>
            Create something<br />
            <span style={{ background: "linear-gradient(90deg,#00FFD1,#FF6BFF)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent" }}>
              extraordinary.
            </span>
          </div>
        </div>
        <div style={{ display: "flex", gap: 10 }}>
          <div onClick={() => setAiVisible(v => !v)} style={{
            width: 38, height: 38, borderRadius: 12,
            background: aiVisible ? "linear-gradient(135deg,#00FFD1,#0057FF)" : "rgba(255,255,255,0.07)",
            display: "flex", alignItems: "center", justifyContent: "center",
            fontSize: 16, cursor: "pointer",
            boxShadow: aiVisible ? "0 0 20px #00FFD150" : "none", transition: "all 0.3s",
          }}>✦</div>
          <div style={{
            width: 38, height: 38, borderRadius: 12,
            background: "linear-gradient(135deg,#FF6BFF,#8B00FF)",
            display: "flex", alignItems: "center", justifyContent: "center", fontSize: 17,
          }}>👤</div>
        </div>
      </div>

      {/* Stats */}
      <div style={{ margin: "16px 18px 0", display: "flex", gap: 8 }}>
        {[{ label: "Videos", val: "24", col: "#00FFD1" }, { label: "Exports", val: "18", col: "#FF6BFF" }, { label: "GB Used", val: "4.2", col: "#FFD600" }].map(s => (
          <div key={s.label} style={{
            flex: 1, background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.07)",
            borderRadius: 14, padding: "10px 0", textAlign: "center",
          }}>
            <div style={{ fontSize: 18, fontWeight: 900, color: s.col }}>{s.val}</div>
            <div style={{ fontSize: 9.5, color: "rgba(200,200,255,0.4)", letterSpacing: "0.05em", marginTop: 2 }}>{s.label.toUpperCase()}</div>
          </div>
        ))}
      </div>

      {/* Live AI badge */}
      <div style={{ margin: "12px 18px 0" }}>
        <div style={{
          background: "linear-gradient(135deg,rgba(0,255,209,0.07),rgba(255,107,255,0.07))",
          border: "1px solid rgba(0,255,209,0.18)", borderRadius: 14,
          padding: "10px 14px", display: "flex", alignItems: "center", gap: 10,
        }}>
          <div style={{
            width: 26, height: 26, borderRadius: 8,
            background: "linear-gradient(135deg,#00FFD1,#0057FF)",
            display: "flex", alignItems: "center", justifyContent: "center", fontSize: 13,
          }}>✦</div>
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 10.5, fontWeight: 800, color: "#F0F0FF" }}>Claude AI · Connected</div>
            <div style={{ fontSize: 9.5, color: "rgba(200,200,255,0.4)" }}>Script & Text → Video use live streaming AI</div>
          </div>
          <div style={{
            width: 7, height: 7, borderRadius: "50%", background: "#00FFD1",
            boxShadow: "0 0 8px #00FFD1", animation: "pulse 2s ease-in-out infinite",
          }} />
        </div>
      </div>

      {/* Features grid */}
      <div style={{ padding: "16px 18px 0" }}>
        <div style={{ fontSize: 10, color: "rgba(200,200,255,0.4)", letterSpacing: "0.1em", fontWeight: 700, marginBottom: 10 }}>CREATE</div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
          {FEATURES.map(f => <FeatureCard key={f.id} f={f} onClick={onFeatureClick} />)}
        </div>
      </div>

      {/* Templates */}
      <div style={{ padding: "18px 18px 0" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
          <div style={{ fontSize: 10, color: "rgba(200,200,255,0.4)", letterSpacing: "0.1em", fontWeight: 700 }}>TEMPLATES</div>
          <div style={{ fontSize: 10, color: "#00FFD1", fontWeight: 700, cursor: "pointer" }}>See All →</div>
        </div>
        <div style={{ display: "flex", gap: 8, overflowX: "auto", paddingBottom: 4 }}>
          {TEMPLATES.map(t => (
            <div key={t.label} style={{
              flexShrink: 0, width: 70, height: 70, borderRadius: 16,
              background: `${t.color}18`, border: `1px solid ${t.color}33`,
              display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 4, cursor: "pointer",
            }}>
              <span style={{ fontSize: 20 }}>{t.emoji}</span>
              <span style={{ fontSize: 9, color: t.color, fontWeight: 700, letterSpacing: "0.04em" }}>{t.label.toUpperCase()}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Recent */}
      <div style={{ padding: "18px 18px 0" }}>
        <div style={{ fontSize: 10, color: "rgba(200,200,255,0.4)", letterSpacing: "0.1em", fontWeight: 700, marginBottom: 10 }}>RECENT</div>
        {RECENT_PROJECTS.map(p => (
          <div key={p.title} style={{
            display: "flex", alignItems: "center", gap: 12,
            background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.06)",
            borderRadius: 14, padding: "11px", cursor: "pointer", marginBottom: 7,
          }}>
            <div style={{
              width: 42, height: 42, borderRadius: 11,
              background: `linear-gradient(135deg,${p.thumb}88,${p.thumb}22)`,
              display: "flex", alignItems: "center", justifyContent: "center", fontSize: 17,
            }}>🎬</div>
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: 12, fontWeight: 700, color: "#F0F0FF" }}>{p.title}</div>
              <div style={{ fontSize: 9.5, color: "rgba(200,200,255,0.4)", marginTop: 2 }}>{p.type} · {p.duration}</div>
            </div>
            <div style={{ fontSize: 11, color: p.thumb }}>▶</div>
          </div>
        ))}
      </div>
    </div>
  );
}

function ProjectsScreen() {
  return (
    <div style={{ flex: 1, overflowY: "auto", padding: "20px 18px 90px" }}>
      <div style={{ fontSize: 20, fontWeight: 900, color: "#F0F0FF", marginBottom: 4 }}>My Projects</div>
      <div style={{ fontSize: 11, color: "rgba(200,200,255,0.4)", marginBottom: 18 }}>24 videos · 4.2 GB</div>
      <div style={{ display: "flex", gap: 8, marginBottom: 18 }}>
        {["All", "Videos", "Drafts", "Shared"].map((f, i) => (
          <div key={f} style={{
            padding: "6px 14px", borderRadius: 20, cursor: "pointer",
            background: i === 0 ? "linear-gradient(135deg,#00FFD1,#0057FF)" : "rgba(255,255,255,0.05)",
            border: i === 0 ? "none" : "1px solid rgba(255,255,255,0.08)",
            fontSize: 11, color: i === 0 ? "#000" : "rgba(200,200,255,0.5)",
            fontWeight: i === 0 ? 800 : 400,
          }}>{f}</div>
        ))}
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
        {[...RECENT_PROJECTS, ...RECENT_PROJECTS].map((p, i) => (
          <div key={i} style={{
            width: "calc(50% - 5px)", background: "rgba(255,255,255,0.03)",
            border: "1px solid rgba(255,255,255,0.07)", borderRadius: 16, overflow: "hidden", cursor: "pointer",
          }}>
            <div style={{ height: 88, background: `linear-gradient(135deg,${p.thumb}55,${p.thumb}22)`, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 26 }}>🎬</div>
            <div style={{ padding: "10px" }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: "#F0F0FF", marginBottom: 2 }}>{p.title}</div>
              <div style={{ fontSize: 9.5, color: "rgba(200,200,255,0.4)" }}>{p.duration} · 4K</div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function TemplatesScreen() {
  return (
    <div style={{ flex: 1, overflowY: "auto", padding: "20px 18px 90px" }}>
      <div style={{ fontSize: 20, fontWeight: 900, color: "#F0F0FF", marginBottom: 4 }}>Templates</div>
      <div style={{ fontSize: 11, color: "rgba(200,200,255,0.4)", marginBottom: 18 }}>Ready-made AI video templates</div>
      {TEMPLATES.map(t => (
        <div key={t.label} style={{ marginBottom: 18 }}>
          <div style={{ fontSize: 10, color: t.color, letterSpacing: "0.1em", fontWeight: 700, marginBottom: 10 }}>{t.emoji} {t.label.toUpperCase()}</div>
          <div style={{ display: "flex", gap: 8, overflowX: "auto", paddingBottom: 4 }}>
            {[1, 2, 3].map(n => (
              <div key={n} style={{
                flexShrink: 0, width: 98, height: 128, borderRadius: 14,
                background: `linear-gradient(145deg,${t.color}22,${t.color}08)`,
                border: `1px solid ${t.color}22`,
                display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 6, cursor: "pointer",
              }}>
                <span style={{ fontSize: 24 }}>{t.emoji}</span>
                <span style={{ fontSize: 9.5, color: "rgba(200,200,255,0.5)" }}>Template {n}</span>
                <div style={{ padding: "3px 10px", borderRadius: 8, background: t.color + "20", border: `1px solid ${t.color}44`, fontSize: 9, color: t.color, fontWeight: 700 }}>USE</div>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function ProfileScreen() {
  return (
    <div style={{ flex: 1, overflowY: "auto", padding: "20px 18px 90px" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 14, marginBottom: 20 }}>
        <div style={{
          width: 54, height: 54, borderRadius: 18,
          background: "linear-gradient(135deg,#FF6BFF,#8B00FF)",
          display: "flex", alignItems: "center", justifyContent: "center", fontSize: 24,
          boxShadow: "0 0 28px #FF6BFF44",
        }}>👤</div>
        <div>
          <div style={{ fontSize: 17, fontWeight: 900, color: "#F0F0FF" }}>Alex Creator</div>
          <div style={{ fontSize: 10.5, color: "#00FFD1", fontWeight: 700 }}>✦ VisionFlow Pro · Claude AI Live</div>
        </div>
      </div>
      <div style={{ background: "linear-gradient(135deg,rgba(0,255,209,0.08),rgba(0,87,255,0.08))", border: "1px solid rgba(0,255,209,0.2)", borderRadius: 18, padding: 16, marginBottom: 18 }}>
        <div style={{ fontSize: 10, color: "rgba(200,200,255,0.4)", letterSpacing: "0.1em", marginBottom: 8 }}>PLAN</div>
        <div style={{ display: "flex", gap: 8 }}>
          {["Pro", "Team", "Business"].map((p, i) => (
            <div key={p} style={{
              flex: 1, textAlign: "center", padding: "10px 0", borderRadius: 12, cursor: "pointer",
              background: i === 0 ? "linear-gradient(135deg,#00FFD1,#0057FF)" : "rgba(255,255,255,0.04)",
              border: i === 0 ? "none" : "1px solid rgba(255,255,255,0.07)",
              fontSize: 11, color: i === 0 ? "#000" : "rgba(200,200,255,0.4)", fontWeight: i === 0 ? 900 : 400,
            }}>{p}</div>
          ))}
        </div>
      </div>
      {[
        { icon: "✦", label: "AI Engine", val: "Claude · Streaming" },
        { icon: "☁️", label: "Cloud Storage", val: "4.2 / 100 GB" },
        { icon: "🎬", label: "Videos Created", val: "24 this month" },
        { icon: "📤", label: "Exports", val: "18 HD, 6 4K" },
        { icon: "🌐", label: "Languages", val: "12 available" },
      ].map(s => (
        <div key={s.label} style={{
          display: "flex", alignItems: "center", gap: 12,
          background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.06)",
          borderRadius: 14, padding: "12px 14px", marginBottom: 8,
        }}>
          <span style={{ fontSize: 15 }}>{s.icon}</span>
          <span style={{ flex: 1, fontSize: 12.5, color: "rgba(200,200,255,0.8)" }}>{s.label}</span>
          <span style={{ fontSize: 11, color: s.label === "AI Engine" ? "#00FFD1" : "rgba(200,200,255,0.4)", fontWeight: s.label === "AI Engine" ? 700 : 400 }}>{s.val}</span>
        </div>
      ))}
    </div>
  );
}

// ─── Root ──────────────────────────────────────────────────────────────────────
export default function VisionFlow() {
  const [activeNav, setActiveNav] = useState("home");
  const [createFeature, setCreateFeature] = useState(null);
  const [aiVisible, setAiVisible] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => { setTimeout(() => setMounted(true), 80); }, []);

  return (
    <div style={{
      minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center",
      background: "#04040F", fontFamily: "'SF Pro Display','Helvetica Neue',sans-serif", padding: "20px 0",
    }}>
      <style>{`
        * { box-sizing: border-box; }
        ::-webkit-scrollbar { width: 0; height: 0; }
        @keyframes spin { to { transform: rotate(360deg); } }
        @keyframes pulse { 0%,100%{opacity:1}50%{opacity:0.4} }
        @keyframes glow { 0%,100%{box-shadow:0 0 20px #00FFD133}50%{box-shadow:0 0 40px #00FFD166} }
      `}</style>

      <div style={{
        width: 375, height: 812, background: "#07071A", borderRadius: 52,
        border: "1.5px solid rgba(255,255,255,0.1)",
        boxShadow: "0 40px 120px rgba(0,0,0,0.85),0 0 0 1px rgba(255,255,255,0.04),inset 0 1px 0 rgba(255,255,255,0.08)",
        position: "relative", overflow: "hidden", display: "flex", flexDirection: "column",
        opacity: mounted ? 1 : 0, transform: mounted ? "none" : "translateY(24px)",
        transition: "opacity 0.6s ease,transform 0.6s cubic-bezier(.4,0,.2,1)",
      }}>
        <Orb color="#00FFD1" size={200} style={{ top: -60, right: -60 }} />
        <Orb color="#8B00FF" size={160} style={{ bottom: 100, left: -40 }} />
        <Orb color="#FF6BFF" size={120} style={{ top: 300, right: -20 }} />

        {/* Status bar */}
        <div style={{ height: 44, display: "flex", alignItems: "center", justifyContent: "space-between", padding: "0 22px 0 26px", flexShrink: 0, position: "relative", zIndex: 10 }}>
          <div style={{ fontSize: 13, fontWeight: 800, color: "#F0F0FF" }}>9:41</div>
          <div style={{ position: "absolute", left: "50%", transform: "translateX(-50%)", width: 116, height: 26, background: "#000", borderRadius: 20, border: "1px solid rgba(255,255,255,0.1)" }} />
          <div style={{ display: "flex", gap: 5, alignItems: "center" }}>
            <span style={{ fontSize: 11, color: "#F0F0FF" }}>●●●</span>
            <span style={{ fontSize: 11, color: "#00FFD1" }}>▮▮▮</span>
          </div>
        </div>

        {/* Logo */}
        <div style={{ padding: "0 18px 12px", display: "flex", alignItems: "center", justifyContent: "space-between", flexShrink: 0, position: "relative", zIndex: 10 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <div style={{ width: 30, height: 30, borderRadius: 10, background: "linear-gradient(135deg,#00FFD1,#0057FF)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 16, animation: "glow 3s ease-in-out infinite" }}>✦</div>
            <span style={{ fontSize: 16, fontWeight: 900, letterSpacing: "-0.04em", background: "linear-gradient(90deg,#00FFD1,#FF6BFF)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent" }}>VisionFlow</span>
          </div>
          <div style={{ padding: "3px 10px", borderRadius: 10, background: "rgba(0,255,209,0.1)", border: "1px solid rgba(0,255,209,0.2)", fontSize: 9.5, color: "#00FFD1", fontWeight: 700 }}>PRO</div>
        </div>

        {/* Content */}
        <div style={{ flex: 1, position: "relative", overflow: "hidden", display: "flex", flexDirection: "column" }}>
          {activeNav === "home" && <HomeScreen onFeatureClick={setCreateFeature} aiVisible={aiVisible} setAiVisible={setAiVisible} />}
          {activeNav === "create" && (
            <div style={{ flex: 1, overflowY: "auto", padding: "20px 18px 90px" }}>
              <div style={{ fontSize: 20, fontWeight: 900, color: "#F0F0FF", marginBottom: 4 }}>Create</div>
              <div style={{ fontSize: 11, color: "rgba(200,200,255,0.4)", marginBottom: 18 }}>✦ Script & Text → Video use live Claude AI</div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                {FEATURES.map(f => <FeatureCard key={f.id} f={f} onClick={setCreateFeature} />)}
              </div>
            </div>
          )}
          {activeNav === "projects" && <ProjectsScreen />}
          {activeNav === "templates" && <TemplatesScreen />}
          {activeNav === "profile" && <ProfileScreen />}

          <AIAssistant visible={aiVisible && !createFeature} />

          {createFeature && <CreateModal feature={createFeature} onClose={() => { setCreateFeature(null); }} onOpen={() => setAiVisible(false)} />}
        </div>

        {/* Bottom Nav */}
        <div style={{ height: 82, flexShrink: 0, background: "rgba(7,7,26,0.96)", backdropFilter: "blur(20px)", borderTop: "1px solid rgba(255,255,255,0.06)", display: "flex", alignItems: "center", padding: "0 8px 8px", position: "relative", zIndex: 20 }}>
          {NAV_ITEMS.map(n => {
            const active = activeNav === n.id;
            return (
              <div key={n.id} onClick={() => { setActiveNav(n.id); setCreateFeature(null); }} style={{
                flex: 1, display: "flex", flexDirection: "column",
                alignItems: "center", justifyContent: "center", gap: 3, cursor: "pointer", padding: "8px 0", position: "relative",
              }}>
                {active && <div style={{ position: "absolute", top: 0, left: "50%", transform: "translateX(-50%)", width: 20, height: 2, borderRadius: 2, background: "linear-gradient(90deg,#00FFD1,#0057FF)" }} />}
                <div style={{ fontSize: active ? 20 : 18, color: active ? "#00FFD1" : "rgba(200,200,255,0.3)", transition: "all 0.2s", filter: active ? "drop-shadow(0 0 6px #00FFD1)" : "none" }}>{n.icon}</div>
                <div style={{ fontSize: 8.5, letterSpacing: "0.06em", fontWeight: 700, color: active ? "#00FFD1" : "rgba(200,200,255,0.25)", transition: "color 0.2s" }}>{n.label.toUpperCase()}</div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
