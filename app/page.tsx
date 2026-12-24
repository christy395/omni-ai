"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  AlertCircle, ArrowUpRight, Bot, Check, ChevronDown, CircleHelp,
  Copy, FileText, Globe2, Image as ImageIcon, Loader2, LogOut, LockKeyhole, Mail, Menu,
  MessageSquare, Paperclip, PanelLeftClose, PanelLeftOpen, Plus,
  Send, Settings, ShieldCheck, Sparkles, SquarePen, Trash2, X, Zap
} from "lucide-react";
import { MODELS, PROVIDER_NAMES, type ModelOption, type ProviderId } from "@/lib/models";


type Attachment = { id: string; name: string; kind: "image" | "text"; data?: string; text?: string };
type Alternate = { modelId: string; answer: string; error?: string };
type ChatMessage = {
  id: string;
  role: "user" | "assistant";
  content: string;
  images?: string[];
  modelId?: string;
  alternates?: Alternate[];
  error?: boolean;
};
type Conversation = { id: string; title: string; modelId: string; messages: ChatMessage[]; updatedAt: number };
type ProviderStatus = {
  id: ProviderId;
  name: string;
  configured: boolean;
  models: { id: string; name: string }[];
  baseUrl?: string;
  modelOverride?: string;
};
type CredentialDraft = { apiKey: string; baseUrl: string; modelOverride: string };
type OmniSession = { user: { id: string; email: string } };
const PROVIDER_CATALOG: ProviderStatus[] = (Object.keys(PROVIDER_NAMES) as ProviderId[]).map((id) => ({
  id,
  name: PROVIDER_NAMES[id],
  configured: false,
  models: MODELS.filter((model) => model.provider === id).map(({ id: modelId, name }) => ({ id: modelId, name }))
}));

const EMPTY_CREDENTIAL_DRAFTS: Record<ProviderId, CredentialDraft> = {
  openai: { apiKey: "", baseUrl: "", modelOverride: "" },
  xai: { apiKey: "", baseUrl: "", modelOverride: "" },
  gemini: { apiKey: "", baseUrl: "", modelOverride: "" },
  glm: { apiKey: "", baseUrl: "", modelOverride: "" },
  christy: { apiKey: "", baseUrl: "", modelOverride: "" },
  anthropic: { apiKey: "", baseUrl: "", modelOverride: "" }
};

const STORAGE_KEY = "omni-ai-conversations-v1";
const DEFAULT_MODEL = "gpt-4.1";

function makeId() {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function newConversation(modelId = DEFAULT_MODEL): Conversation {
  return { id: makeId(), title: "New conversation", modelId, messages: [], updatedAt: Date.now() };
}

function titleFrom(text: string) {
  const clean = text.replace(/\s+/g, " ").trim();
  return clean.length > 42 ? clean.slice(0, 42) + "…" : clean || "New conversation";
}

function modelFor(id: string): ModelOption {
  return MODELS.find((model) => model.id === id) || MODELS[1];
}

export default function HomePage() {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeId, setActiveId] = useState("");
  const [ready, setReady] = useState(false);
  const [prompt, setPrompt] = useState("");
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [busy, setBusy] = useState(false);
  const [compareMode, setCompareMode] = useState(false);
  const [compareModelId, setCompareModelId] = useState("gemini-2.5-flash");
  const [providerStatuses, setProviderStatuses] = useState<ProviderStatus[]>(PROVIDER_CATALOG);
  const [showSettings, setShowSettings] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileSidebar, setMobileSidebar] = useState(false);
  const [copiedId, setCopiedId] = useState("");
  const [notice, setNotice] = useState("");
  const [accessCode, setAccessCode] = useState("");
  const [credentialDrafts, setCredentialDrafts] = useState<Record<ProviderId, CredentialDraft>>(EMPTY_CREDENTIAL_DRAFTS);
  const [credentialBusy, setCredentialBusy] = useState<ProviderId | "">("");
  const [credentialNotice, setCredentialNotice] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const promptRef = useRef<HTMLTextAreaElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const deletedIdsRef = useRef<string[]>([]);
  const [session, setSession] = useState<OmniSession | null>(null);
  const [databaseConfigured, setDatabaseConfigured] = useState(true);
  const [databaseError, setDatabaseError] = useState("");
  const [authReady, setAuthReady] = useState(false);
  const [authMode, setAuthMode] = useState<"signin" | "signup">("signin");
  const [authEmail, setAuthEmail] = useState("");
  const [authPassword, setAuthPassword] = useState("");
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState("");
  const [authMessage, setAuthMessage] = useState("");

  useEffect(() => {
    let mounted = true;
    fetch("/api/auth/session", { cache: "no-store" })
      .then(async (response) => {
        const data = await response.json().catch(() => ({}));
        if (!mounted) return;
        setDatabaseConfigured(response.ok);
        setDatabaseError(response.ok ? "" : (typeof data.error === "string" ? data.error : "MongoDB connection failed."));
        if (response.ok) setSession(data.user || null);
        else setSession(null);
      })
      .catch(() => {
        if (!mounted) return;
        setDatabaseConfigured(false);
        setDatabaseError("Omni AI could not reach the database service. Check the connection and try again.");
        setSession(null);
      })
      .finally(() => { if (mounted) setAuthReady(true); });
    return () => { mounted = false; };
  }, []);

  useEffect(() => {
    try { setAccessCode(window.localStorage.getItem("omni-ai-access-code") || ""); } catch { /* storage may be unavailable */ }
  }, []);

  useEffect(() => {
    if (!session) {
      setProviderStatuses(PROVIDER_CATALOG);
      setCredentialDrafts(EMPTY_CREDENTIAL_DRAFTS);
      setCredentialNotice("");
      return;
    }
    let cancelled = false;
    fetch("/api/credentials")
      .then(async (response) => {
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.error || "Could not load API key status.");
        if (!cancelled && Array.isArray(data.providers)) {
          setProviderStatuses(data.providers);
          setCredentialDrafts((current) => {
            const next = { ...current };
            for (const provider of data.providers as ProviderStatus[]) {
              next[provider.id] = {
                ...next[provider.id],
                baseUrl: provider.baseUrl || next[provider.id].baseUrl,
                modelOverride: provider.modelOverride || next[provider.id].modelOverride
              };
            }
            return next;
          });
        }
      })
      .catch((error) => {
        if (!cancelled) setCredentialNotice(error instanceof Error ? error.message : "Could not load API key status.");
      });
    return () => { cancelled = true; };
  }, [session]);

  useEffect(() => {
    if (!authReady) return;
    if (!session) {
      setReady(false);
      return;
    }
    let cancelled = false;
    const load = async () => {
      setReady(false);
      try {
        const response = await fetch("/api/conversations");
        if (!response.ok) {
          const data = await response.json().catch(() => ({}));
          throw new Error(data.error || "Cloud storage could not be reached.");
        }
        const data = await response.json();
        let saved = Array.isArray(data.conversations) ? data.conversations as Conversation[] : [];
        if (!saved.length) {
          let legacy: Conversation[] = [];
          try {
            const raw = window.localStorage.getItem(STORAGE_KEY);
            const parsed = raw ? JSON.parse(raw) : [];
            if (Array.isArray(parsed)) legacy = parsed.slice(0, 200);
          } catch { /* Ignore invalid legacy browser data. */ }
          if (legacy.length) {
            const migrated = await fetch("/api/conversations", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ conversations: legacy, deletedIds: [] })
            });
            if (!migrated.ok) throw new Error("Your previous browser chats could not be imported. Check the database setup.");
            saved = legacy;
          }
        }
        if (!saved.length) saved = [newConversation()];
        // Once this account's cloud history is loaded, discard the legacy browser copy.
        // This prevents chats from being imported into another account on a shared device.
        try { window.localStorage.removeItem(STORAGE_KEY); } catch { /* storage may be unavailable */ }
        if (!cancelled) {
          setConversations(saved);
          setActiveId(saved[0]?.id || "");
          setReady(true);
        }
      } catch (error) {
        if (!cancelled) {
          // Do not copy local browser data into an account unless the cloud import succeeds.
          const fallback = [newConversation()];
          setConversations(fallback);
          setActiveId(fallback[0].id);
          setNotice(error instanceof Error ? error.message : "Cloud chat storage is unavailable. Check MongoDB setup.");
          setReady(true);
        }
      }
    };
    void load();
    return () => { cancelled = true; };
  }, [authReady, session]);

  useEffect(() => {
    if (!ready || !session) return;
    const timer = window.setTimeout(() => {
      const deletedIds = [...new Set(deletedIdsRef.current)];
      const safe = conversations.map((conversation) => ({
        ...conversation,
        messages: conversation.messages.map(({ images, ...message }) => ({
          ...message,
          content: images?.length && message.role === "user" && !message.content.includes("[Image attached]")
            ? message.content + "\n\n[Image attached in the original session]"
            : message.content
        }))
      }));
      void fetch("/api/conversations", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ conversations: safe, deletedIds })
      }).then(async (response) => {
        if (!response.ok) {
          const data = await response.json().catch(() => ({}));
          throw new Error(data.error || "Cloud save failed.");
        }
        deletedIdsRef.current = deletedIdsRef.current.filter((id) => !deletedIds.includes(id));
        setNotice((current) => current.startsWith("Cloud sync") || current.startsWith("Could not save") ? "" : current);
      }).catch((error) => {
        setNotice(`Cloud sync failed: ${error instanceof Error ? error.message : "Please check your connection."}`);
      });
    }, 700);
    return () => window.clearTimeout(timer);
  }, [conversations, ready, session]);

  const activeConversation = conversations.find((item) => item.id === activeId);
  const activeModel = modelFor(activeConversation?.modelId || DEFAULT_MODEL);
  const configuredCount = providerStatuses.filter((item) => item.configured).length;
  const sortedConversations = useMemo(
    () => [...conversations].sort((a, b) => b.updatedAt - a.updatedAt),
    [conversations]
  );

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [activeConversation?.messages.length, busy]);

  async function submitAuth(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (authBusy) return;
    setAuthBusy(true);
    setAuthError("");
    setAuthMessage("");
    try {
      const endpoint = authMode === "signup" ? "/api/auth/register" : "/api/auth/login";
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: authEmail.trim(), password: authPassword })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Authentication failed. Please try again.");
      setSession(data.user || null);
      setDatabaseConfigured(true);
      setAuthPassword("");
      setAuthMessage(authMode === "signup" ? "Your account is ready." : "");
    } catch (error) {
      setAuthError(error instanceof Error ? error.message : "Authentication failed. Please try again.");
    } finally {
      setAuthBusy(false);
    }
  }

  async function signOut() {
    const response = await fetch("/api/auth/logout", { method: "POST" });
    if (!response.ok) {
      setNotice("Could not sign out. Please try again.");
      return;
    }
    setSession(null);
    setConversations([]);
    setActiveId("");
    setReady(false);
    setProviderStatuses(PROVIDER_CATALOG);
    setCredentialDrafts(EMPTY_CREDENTIAL_DRAFTS);
  }

  async function refreshCredentialStatus() {
    if (!session) return;
    const response = await fetch("/api/credentials");
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || "Could not refresh API key status.");
    setProviderStatuses(data.providers || []);
    setCredentialDrafts((current) => {
      const next = { ...current };
      for (const provider of (data.providers || []) as ProviderStatus[]) {
        next[provider.id] = {
          ...next[provider.id],
          baseUrl: provider.baseUrl || next[provider.id].baseUrl,
          modelOverride: provider.modelOverride || next[provider.id].modelOverride
        };
      }
      return next;
    });
  }

  async function saveCredential(provider: ProviderId) {
    if (!session || credentialBusy) return;
    const draft = credentialDrafts[provider];
    setCredentialBusy(provider);
    setCredentialNotice("");
    try {
      const response = await fetch("/api/credentials", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          provider,
          apiKey: draft.apiKey,
          ...(provider === "christy" ? { baseUrl: draft.baseUrl, modelOverride: draft.modelOverride } : {})
        })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Could not save your API key.");
      setCredentialDrafts((current) => ({
        ...current,
        [provider]: { ...current[provider], apiKey: "" }
      }));
      await refreshCredentialStatus();
      setCredentialNotice(`${PROVIDER_NAMES[provider]} key saved securely. It will not be displayed again.`);
    } catch (error) {
      setCredentialNotice(error instanceof Error ? error.message : "Could not save your API key.");
    } finally {
      setCredentialBusy("");
    }
  }

  async function removeCredential(provider: ProviderId) {
    if (!session || credentialBusy) return;
    setCredentialBusy(provider);
    setCredentialNotice("");
    try {
      const response = await fetch("/api/credentials", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ provider })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Could not remove your API key.");
      await refreshCredentialStatus();
      setCredentialDrafts((current) => ({
        ...current,
        [provider]: { apiKey: "", baseUrl: "", modelOverride: "" }
      }));
      setCredentialNotice(`${PROVIDER_NAMES[provider]} key removed from your account.`);
    } catch (error) {
      setCredentialNotice(error instanceof Error ? error.message : "Could not remove your API key.");
    } finally {
      setCredentialBusy("");
    }
  }

  function updateConversation(id: string, updater: (conversation: Conversation) => Conversation) {
    setConversations((current) => current.map((conversation) =>
      conversation.id === id ? updater(conversation) : conversation
    ));
  }

  function startNewChat() {
    if (busy) return;
    const fresh = newConversation(activeModel.id);
    setConversations((current) => [fresh, ...current]);
    setActiveId(fresh.id);
    setPrompt("");
    setAttachments([]);
    setMobileSidebar(false);
  }

  function selectConversation(id: string) {
    if (busy) return;
    setActiveId(id);
    setMobileSidebar(false);
    setAttachments([]);
  }

  function selectModel(id: string) {
    if (!activeConversation) return;
    updateConversation(activeConversation.id, (conversation) => ({ ...conversation, modelId: id, updatedAt: Date.now() }));
  }

  function deleteConversation(id: string) {
    if (busy) return;
    deletedIdsRef.current.push(id);
    const remaining = conversations.filter((conversation) => conversation.id !== id);
    if (remaining.length) {
      setConversations(remaining);
      if (activeId === id) setActiveId(remaining[0].id);
    } else {
      const fresh = newConversation();
      setConversations([fresh]);
      setActiveId(fresh.id);
    }
  }

  async function addFiles(fileList: FileList | null) {
    if (!fileList) return;
    const next: Attachment[] = [];
    for (const file of Array.from(fileList).slice(0, 3)) {
      if (file.type.startsWith("image/") && file.size > 2 * 1024 * 1024) {
        setNotice(file.name + " is too large. Images must be 2 MB or smaller.");
        continue;
      }
      if (file.size > 4 * 1024 * 1024) {
        setNotice(`${file.name} is too large. The limit is 4 MB per file.`);
        continue;
      }
      if (file.type.startsWith("image/")) {
        if (attachments.some((item) => item.kind === "image") || next.some((item) => item.kind === "image")) {
          setNotice("Attach one image per message for now.");
          continue;
        }
        const data = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result));
          reader.onerror = () => reject(new Error("Could not read image."));
          reader.readAsDataURL(file);
        }).catch(() => "");
        if (data) next.push({ id: makeId(), name: file.name, kind: "image", data });
      } else if (/\.(txt|md|csv|json|log|xml)$/i.test(file.name) || file.type.startsWith("text/")) {
        const text = await file.text();
        next.push({ id: makeId(), name: file.name, kind: "text", text: text.slice(0, 30_000) });
      } else {
        setNotice("Use images or text files (TXT, Markdown, CSV, JSON, XML, and logs).");
      }
    }
    setAttachments((current) => [...current, ...next].slice(0, 3));
    if (fileRef.current) fileRef.current.value = "";
  }

  async function sendMessage(event?: FormEvent) {
    event?.preventDefault();
    if (busy || !activeConversation) return;
    const userText = prompt.trim();
    if (!userText && !attachments.length) return;

    const attachmentText = attachments.filter((item) => item.kind === "text")
      .map((item) => `\n\n[File: ${item.name}]\n${item.text}`)
      .join("");
    const images = attachments.filter((item) => item.kind === "image" && item.data)
      .map((item) => item.data as string);
    const content = (userText || "Please inspect the attached file.") + attachmentText +
      (images.length ? "\n\n[Image attached]" : "");
    const userMessage: ChatMessage = { id: makeId(), role: "user", content, images };
    const nextMessages = [...activeConversation.messages, userMessage];
    const targetId = activeConversation.id;
    const chosen = activeModel;
    const compareModel = modelFor(compareModelId);

    updateConversation(targetId, (conversation) => ({
      ...conversation,
      title: conversation.messages.length ? conversation.title : titleFrom(userText || attachments[0]?.name || "New conversation"),
      messages: nextMessages,
      updatedAt: Date.now()
    }));
    setPrompt("");
    setAttachments([]);
    setBusy(true);
    setNotice("");

    const requestModel = async (model: ModelOption) => {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(accessCode ? { "x-omni-access-code": accessCode } : {})
        },
        body: JSON.stringify({
          provider: model.provider,
          model: model.id,
          messages: nextMessages.slice(-12).map((message) => ({
            role: message.role,
            content: message.content,
            images: message.id === userMessage.id ? (message.images || []) : []
          }))
        })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "The request could not be completed.");
      return String(data.answer || "");
    };

    try {
      if (compareMode && compareModel.id !== chosen.id) {
        const results = await Promise.allSettled([requestModel(chosen), requestModel(compareModel)]);
        const primary = results[0].status === "fulfilled"
          ? results[0].value
          : `Error: ${results[0].reason instanceof Error ? results[0].reason.message : "Request failed"}`;
        const alternate: Alternate = results[1].status === "fulfilled"
          ? { modelId: compareModel.id, answer: results[1].value }
          : { modelId: compareModel.id, answer: "", error: results[1].reason instanceof Error ? results[1].reason.message : "Request failed" };
        const assistantMessage: ChatMessage = {
          id: makeId(), role: "assistant", content: primary, modelId: chosen.id,
          error: results[0].status === "rejected", alternates: [alternate]
        };
        updateConversation(targetId, (conversation) => ({
          ...conversation, messages: [...conversation.messages, assistantMessage], updatedAt: Date.now()
        }));
      } else {
        const answer = await requestModel(chosen);
        const assistantMessage: ChatMessage = { id: makeId(), role: "assistant", content: answer, modelId: chosen.id };
        updateConversation(targetId, (conversation) => ({
          ...conversation, messages: [...conversation.messages, assistantMessage], updatedAt: Date.now()
        }));
      }
    } catch (error) {
      const assistantMessage: ChatMessage = {
        id: makeId(), role: "assistant",
        content: error instanceof Error ? error.message : "Something went wrong. Please try again.",
        modelId: chosen.id, error: true
      };
      updateConversation(targetId, (conversation) => ({
        ...conversation, messages: [...conversation.messages, assistantMessage], updatedAt: Date.now()
      }));
    } finally {
      setBusy(false);
      promptRef.current?.focus();
    }
  }

  async function copyText(id: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(""), 1600);
    } catch {
      setNotice("Clipboard access is unavailable in this browser.");
    }
  }

  function handlePromptKey(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      void sendMessage();
    }
  }

  if (!authReady) {
    return <main className="auth-shell"><div className="auth-card"><div className="auth-mark"><Sparkles size={22} /></div><p className="auth-kicker">OMNI AI WORKSPACE</p><h1>Loading your account</h1><p className="auth-description">Checking your secure sign-in session…</p><div className="auth-spinner"><Loader2 className="spin" size={22} /></div></div></main>;
  }
  if (!databaseConfigured) {
    const authRejected = /rejected|authentication failed|bad auth/i.test(databaseError);
    return <main className="auth-shell"><section className="auth-card"><div className="auth-mark"><LockKeyhole size={22} /></div><p className="auth-kicker">DATABASE CONNECTION</p><h1>{authRejected ? "MongoDB login rejected" : "Database connection issue"}</h1><p className="auth-description">{databaseError || "MongoDB is not connected."}</p><p className="auth-description">{authRejected ? "In MongoDB Atlas → Database Access, reset the database user password. Then replace MONGODB_URI in Vercel with the updated Atlas connection string and redeploy. Encode reserved characters in the password." : "Check that MONGODB_URI_MONGODB_URI (Vercel MongoDB integration) or MONGODB_URI is available in Production, and that the Atlas cluster is running and allows the connection."} Do not share your connection string or password.</p><a className="auth-submit auth-link-button" href="https://vercel.com/christy395s-projects/omni-ai/settings/environment-variables" target="_blank" rel="noreferrer">Open Vercel environment variables <ArrowUpRight size={16} /></a></section></main>;
  }
  if (!session) {
    return (
      <main className="auth-shell">
        <section className="auth-card">
          <div className="auth-mark"><Sparkles size={22} /></div>
          <p className="auth-kicker">YOUR PERSONAL AI WORKSPACE</p>
          <h1>{authMode === "signup" ? "Create your account" : "Welcome back"}</h1>
          <p className="auth-description">{authMode === "signup" ? "Create an account to keep your conversations synced across your devices." : "Sign in to continue to your saved AI conversations."}</p>
          <form className="auth-form" onSubmit={submitAuth}>
            <label><span><Mail size={14} /> Email address</span><input type="email" autoComplete="email" value={authEmail} onChange={(event) => setAuthEmail(event.target.value)} placeholder="you@example.com" required /></label>
            <label><span><LockKeyhole size={14} /> Password</span><input type="password" autoComplete={authMode === "signup" ? "new-password" : "current-password"} minLength={8} value={authPassword} onChange={(event) => setAuthPassword(event.target.value)} placeholder="At least 8 characters" required /></label>
            <button className="auth-submit" type="submit" disabled={authBusy}>{authBusy ? <Loader2 className="spin" size={17} /> : null}{authMode === "signup" ? "Create account" : "Sign in"}</button>
          </form>
          {authError && <div className="auth-feedback auth-error"><AlertCircle size={15} />{authError}</div>}
          {authMessage && <div className="auth-feedback auth-success"><Check size={15} />{authMessage}</div>}
          <button className="auth-switch" onClick={() => { setAuthMode((mode) => mode === "signin" ? "signup" : "signin"); setAuthError(""); setAuthMessage(""); }}>
            {authMode === "signup" ? "Already have an account? Sign in" : "New to Omni AI? Create an account"}
          </button>
          <p className="auth-privacy">Your conversations are private to your account. Provider API keys stay on the server.</p>
        </section>
      </main>
    );
  }
  if (!ready) {
    return <main className="auth-shell"><div className="auth-card"><div className="auth-mark"><Sparkles size={22} /></div><h1>Loading your chats</h1><p className="auth-description">Syncing your saved conversations…</p><div className="auth-spinner"><Loader2 className="spin" size={22} /></div></div></main>;
  }

  const showWelcome = !activeConversation?.messages.length;

  return (
    <main className="app-shell">
      {mobileSidebar && <button className="mobile-scrim" aria-label="Close menu" onClick={() => setMobileSidebar(false)} />}
      <aside className={`sidebar ${sidebarOpen ? "sidebar-open" : "sidebar-closed"} ${mobileSidebar ? "mobile-visible" : ""}`}>
        <div className="brand-row">
          <div className="brand-mark"><Sparkles size={19} strokeWidth={2.3} /></div>
          {sidebarOpen && <div className="brand-name">omni<span>ai</span><small>YOUR AI WORKSPACE</small></div>}
          <button className="icon-button sidebar-toggle" title="Collapse sidebar" onClick={() => setSidebarOpen((value) => !value)}>
            {sidebarOpen ? <PanelLeftClose size={18} /> : <PanelLeftOpen size={18} />}
          </button>
        </div>

        <button className="new-chat-button" onClick={startNewChat}>
          <Plus size={18} /><span>{sidebarOpen ? "New chat" : "New"}</span><kbd>⌘ K</kbd>
        </button>

        {sidebarOpen && (
          <>
            <div className="sidebar-section-title">WORKSPACE</div>
            <button className="nav-item active"><MessageSquare size={17} /><span>All conversations</span></button>
            <button className="nav-item" onClick={() => setShowSettings(true)}><Globe2 size={17} /><span>AI providers</span><span className="nav-count">{configuredCount}/{providerStatuses.length || 5}</span></button>
            <div className="history-heading"><span>RECENT CHATS</span><span>{conversations.length}</span></div>
          </>
        )}

        <div className="conversation-list">
          {sortedConversations.map((conversation) => (
            <div className={`conversation-row ${activeId === conversation.id ? "selected" : ""}`} key={conversation.id}>
              <button className="conversation-select" onClick={() => selectConversation(conversation.id)} title={conversation.title}>
                <MessageSquare size={15} />
                {sidebarOpen && <span>{conversation.title}</span>}
              </button>
              {sidebarOpen && (
                <button className="conversation-delete" title="Delete conversation" onClick={() => deleteConversation(conversation.id)}>
                  <Trash2 size={14} />
                </button>
              )}
            </div>
          ))}
          {sidebarOpen && conversations.length === 0 && <div className="empty-history">Your chats will appear here.</div>}
        </div>

        <div className="sidebar-bottom">
          <div className="sidebar-status"><span className={configuredCount ? "status-dot online" : "status-dot"}></span>{sidebarOpen && <span>{configuredCount ? `${configuredCount} provider${configuredCount === 1 ? "" : "s"} connected` : "Connect an AI provider"}</span>}</div>
          <button className="profile-button" onClick={() => setShowSettings(true)}>
            <div className="avatar">O</div>
            {sidebarOpen && <><span className="profile-name">{session.user.email || "Your account"}</span><Settings size={16} className="profile-settings" /></>}
          </button>
        </div>
      </aside>

      <section className="main-panel">
        <header className="topbar">
          <div className="topbar-left">
            <button className="icon-button mobile-menu" onClick={() => setMobileSidebar(true)} aria-label="Open menu"><Menu size={19} /></button>
            <span className="breadcrumb-muted">Workspace</span><span className="breadcrumb-sep">/</span>
            <span className="breadcrumb-current">{showWelcome ? "New conversation" : activeConversation?.title}</span>
          </div>
          <div className="topbar-right">
            <div className="secure-label"><ShieldCheck size={14} /> Server-side keys</div>
            <button className="settings-button" onClick={() => setShowSettings(true)}><Settings size={16} /><span>Settings</span></button>
            <button className="settings-button" onClick={() => void signOut()} title="Sign out"><LogOut size={16} /><span>Sign out</span></button>
          </div>
        </header>

        <div className="chat-scroll">
          {showWelcome ? (
            <div className="welcome-wrap">
              <div className="welcome-eyebrow"><span className="eyebrow-line"></span><Sparkles size={13} /> ONE WORKSPACE. EVERY MODEL. <span className="eyebrow-line"></span></div>
              <div className="welcome-title">What can we <span>figure out</span><br />together?</div>
              <p className="welcome-subtitle">Choose an AI model, ask anything, and compare answers from different providers — all in one place.</p>

              <div className="quick-grid">
                <button className="quick-card" onClick={() => setPrompt("Help me understand a difficult topic step by step.")}>
                  <div className="quick-icon violet"><Sparkles size={18} /></div><strong>Learn something</strong><span>Break down a complex topic</span><ArrowUpRight size={15} className="quick-arrow" />
                </button>
                <button className="quick-card" onClick={() => setPrompt("Help me plan and structure a new software project.")}>
                  <div className="quick-icon cyan"><Zap size={18} /></div><strong>Build a project</strong><span>Turn an idea into a plan</span><ArrowUpRight size={15} className="quick-arrow" />
                </button>
                <button className="quick-card" onClick={() => setPrompt("Review this code and suggest improvements: ")}>
                  <div className="quick-icon orange"><FileText size={18} /></div><strong>Review code</strong><span>Debug, explain, improve</span><ArrowUpRight size={15} className="quick-arrow" />
                </button>
                <button className="quick-card" onClick={() => { setCompareMode(true); setPrompt("Compare two approaches to "); }}>
                  <div className="quick-icon green"><Globe2 size={18} /></div><strong>Compare models</strong><span>See different AI perspectives</span><ArrowUpRight size={15} className="quick-arrow" />
                </button>
              </div>
              <div className="welcome-footnote"><ShieldCheck size={14} /> Signed in as {session.user.email}. Chats sync securely to your account.</div>
            </div>
          ) : (
            <div className="messages-wrap">
              {activeConversation?.messages.map((message) => (
                <div className={`message-block ${message.role === "user" ? "user-block" : "assistant-block"}`} key={message.id}>
                  <div className="message-avatar">{message.role === "user" ? <span>Y</span> : <Sparkles size={16} />}</div>
                  <div className="message-content-wrap">
                    <div className="message-meta">
                      <strong>{message.role === "user" ? "You" : "Omni AI"}</strong>
                      {message.role === "assistant" && message.modelId && <span className="model-chip">{modelFor(message.modelId).name}</span>}
                    </div>
                    {message.images?.length ? <div className="message-images">{message.images.map((image, index) => <img src={image} alt={`Attachment ${index + 1}`} key={index} />)}</div> : null}
                    <div className={`markdown-body ${message.error ? "error-copy" : ""}`}>
                      {message.role === "assistant" && !message.error
                        ? <ReactMarkdown remarkPlugins={[remarkGfm]}>{message.content}</ReactMarkdown>
                        : <p>{message.content}</p>}
                    </div>
                    {message.role === "assistant" && (
                      <div className="message-actions">
                        <button onClick={() => copyText(message.id, message.content)}><Copy size={13} />{copiedId === message.id ? "Copied" : "Copy"}</button>
                        {message.alternates?.length ? <span className="compare-result-label">Comparison</span> : null}
                      </div>
                    )}
                    {message.alternates?.map((alternate) => (
                      <div className="alternate-answer" key={alternate.modelId}>
                        <div className="alternate-heading"><span className="alternate-dot"></span><strong>{modelFor(alternate.modelId).name}</strong><span>Compared response</span></div>
                        {alternate.error
                          ? <div className="error-copy">{alternate.error}</div>
                          : <div className="markdown-body"><ReactMarkdown remarkPlugins={[remarkGfm]}>{alternate.answer}</ReactMarkdown></div>}
                        {!alternate.error && <button className="copy-alternate" onClick={() => copyText(message.id + alternate.modelId, alternate.answer)}><Copy size={13} />{copiedId === message.id + alternate.modelId ? "Copied" : "Copy response"}</button>}
                      </div>
                    ))}
                  </div>
                </div>
              ))}
              {busy && (
                <div className="message-block assistant-block">
                  <div className="message-avatar"><Sparkles size={16} /></div>
                  <div className="message-content-wrap"><div className="message-meta"><strong>Omni AI</strong><span className="model-chip">{activeModel.name}</span></div><div className="thinking-line"><span className="thinking-dots"><i></i><i></i><i></i></span>Thinking through your request…</div></div>
                </div>
              )}
              <div ref={bottomRef} />
            </div>
          )}
        </div>

        <div className="composer-area">
          {notice && <div className="notice-line"><AlertCircle size={14} />{notice}<button onClick={() => setNotice("")}><X size={13} /></button></div>}
          {compareMode && (
            <div className="compare-strip">
              <div><span className="compare-icon">⇄</span><strong>Compare mode</strong><span className="compare-caption">Ask two models the same question</span></div>
              <label>Second model
                <select value={compareModelId} onChange={(event) => setCompareModelId(event.target.value)}>
                  {MODELS.filter((model) => model.id !== activeModel.id).map((model) => <option value={model.id} key={model.id}>{model.name}</option>)}
                </select>
              </label>
              <button className="compare-close" onClick={() => setCompareMode(false)} aria-label="Turn off compare mode"><X size={15} /></button>
            </div>
          )}
          {attachments.length > 0 && (
            <div className="attachment-tray">
              {attachments.map((attachment) => <div className="attachment-pill" key={attachment.id}>
                {attachment.kind === "image" ? <ImageIcon size={14} /> : <FileText size={14} />}
                <span>{attachment.name}</span><button onClick={() => setAttachments((current) => current.filter((item) => item.id !== attachment.id))}><X size={13} /></button>
              </div>)}
            </div>
          )}
          <form className="composer" onSubmit={sendMessage}>
            <textarea ref={promptRef} value={prompt} onChange={(event) => setPrompt(event.target.value)}
              onKeyDown={handlePromptKey} placeholder="Message Omni AI…" rows={1} disabled={busy} />
            <div className="composer-toolbar">
              <div className="composer-tools">
                <button type="button" className="tool-button" onClick={() => fileRef.current?.click()} title="Attach images or text files"><Paperclip size={16} /><span>Attach</span></button>
                <input ref={fileRef} type="file" hidden multiple accept="image/*,.txt,.md,.csv,.json,.xml,.log" onChange={(event) => void addFiles(event.target.files)} />
                <button type="button" className={`tool-button ${compareMode ? "tool-selected" : ""}`} onClick={() => setCompareMode((value) => !value)} title="Compare two models"><span className="compare-glyph">⇄</span><span>Compare</span></button>
              </div>
              <div className="composer-right">
                <label className="model-select-wrap">
                  <span className="model-provider-dot"></span>
                  <select aria-label="Choose model" value={activeModel.id} onChange={(event) => selectModel(event.target.value)}>
                    {(["openai", "xai", "gemini", "glm", "christy", "anthropic"] as ProviderId[]).map((provider) => (
                      <optgroup label={PROVIDER_NAMES[provider]} key={provider}>
                        {MODELS.filter((model) => model.provider === provider).map((model) => <option value={model.id} key={model.id}>{model.name}</option>)}
                      </optgroup>
                    ))}
                  </select>
                  <ChevronDown size={13} />
                </label>
                <button className="send-button" type="submit" disabled={busy || (!prompt.trim() && !attachments.length)} aria-label="Send message">
                  {busy ? <Loader2 size={17} className="spin" /> : <Send size={16} />}
                </button>
              </div>
            </div>
          </form>
          <div className="composer-disclaimer">AI can make mistakes. Check important information. <span>·</span> Enter to send, Shift + Enter for a new line.</div>
        </div>
      </section>

      {showSettings && (
        <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setShowSettings(false); }}>
          <section className="settings-modal" role="dialog" aria-modal="true" aria-labelledby="settings-title">
            <div className="modal-heading"><div><div className="modal-kicker">WORKSPACE SETTINGS</div><h2 id="settings-title">Connect your AI models</h2><p>Keys are read only by the server. Never paste API keys into chat.</p></div><button className="icon-button" onClick={() => setShowSettings(false)} aria-label="Close settings"><X size={19} /></button></div>
            <div className="provider-list credential-list">
              {providerStatuses.map((provider) => (
                <form className="credential-card" key={provider.id} onSubmit={(event) => { event.preventDefault(); void saveCredential(provider.id); }}>
                  <div className="credential-heading">
                    <div className={`provider-logo provider-${provider.id}`}>{provider.id === "openai" ? "O" : provider.id === "xai" ? "X" : provider.id === "gemini" ? "✦" : provider.id === "glm" ? "智" : provider.id === "christy" ? "C" : "A"}</div>
                    <div className="provider-copy">
                      <strong>{provider.name}</strong>
                      <span>{provider.models.map((model) => model.name).join(" · ")}</span>
                    </div>
                    <span className={`provider-state ${provider.configured ? "connected" : ""}`}><i></i>{provider.configured ? "Key saved" : "Key required"}</span>
                  </div>
                  <label className="credential-label">Your API key
                    <input
                      type="password"
                      autoComplete="new-password"
                      value={credentialDrafts[provider.id].apiKey}
                      onChange={(event) => setCredentialDrafts((current) => ({
                        ...current,
                        [provider.id]: { ...current[provider.id], apiKey: event.target.value }
                      }))}
                      placeholder={provider.configured ? "Saved securely — enter a new key to replace" : "Paste your provider API key"}
                    />
                  </label>
                  {provider.id === "christy" && (
                    <>
                      <label className="credential-label">Your Christy AI API base URL
                        <input
                          type="url"
                          value={credentialDrafts.christy.baseUrl}
                          onChange={(event) => setCredentialDrafts((current) => ({
                            ...current,
                            christy: { ...current.christy, baseUrl: event.target.value }
                          }))}
                          placeholder="https://your-api.example.com/v1"
                        />
                      </label>
                      <label className="credential-label">Model ID (optional)
                        <input
                          type="text"
                          value={credentialDrafts.christy.modelOverride}
                          onChange={(event) => setCredentialDrafts((current) => ({
                            ...current,
                            christy: { ...current.christy, modelOverride: event.target.value }
                          }))}
                          placeholder="christy-ai-1-nano"
                        />
                      </label>
                      <p className="credential-hint">The base URL must expose an OpenAI-compatible /chat/completions endpoint.</p>
                    </>
                  )}
                  <div className="credential-actions">
                    <button className="credential-save" type="submit" disabled={credentialBusy !== "" || (!credentialDrafts[provider.id].apiKey.trim() && !provider.configured)}>
                      {credentialBusy === provider.id ? <Loader2 size={14} className="spin" /> : <Check size={14} />}
                      {provider.configured ? "Update key" : "Save my key"}
                    </button>
                    {provider.configured && <button className="credential-remove" type="button" disabled={credentialBusy !== ""} onClick={() => void removeCredential(provider.id)}>Remove key</button>}
                  </div>
                </form>
              ))}
            </div>
            {credentialNotice && <div className="credential-notice"><AlertCircle size={14} />{credentialNotice}</div>}
            <div className="setup-instructions">
              <div className="setup-title"><ShieldCheck size={17} /> Bring your own API key</div>
              <p>Each account uses its own provider key and pays the provider directly. Omni AI encrypts keys before storing them. Keys are never shown back in the browser.</p>
              <p className="credential-hint">Your key is only sent to the provider you select when you send a message. Compare mode uses a key for each selected provider.</p>
              <label className="access-code-field">Additional workspace access code (optional)
                <input type="password" autoComplete="current-password" value={accessCode} onChange={(event) => { setAccessCode(event.target.value); try { window.localStorage.setItem("omni-ai-access-code", event.target.value); } catch { /* storage disabled */ } }} placeholder="Only needed if the workspace owner enabled one" />
              </label>
              <a href="https://github.com/christy395/omni-ai#bring-your-own-key" target="_blank" rel="noreferrer">Read API key and privacy guide <ArrowUpRight size={14} /></a>
            </div>
            <div className="modal-footer"><span>{configuredCount} of {providerStatuses.length} providers have your keys</span><button onClick={() => { void refreshCredentialStatus().catch((error) => setCredentialNotice(error.message)); }}>Refresh status</button></div>
          </section>
        </div>
      )}
    </main>
  );
}
