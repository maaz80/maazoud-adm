import React, { useState, useEffect, useRef } from 'react';
import ReactMarkdown from 'react-markdown';
import {
  FiMessageSquare,
  FiX,
  FiSend,
  FiRotateCcw,
  FiCopy,
  FiCheck,
  FiCpu,
  FiDatabase
} from 'react-icons/fi';
import { supabase } from '../../utils/supabase';
import { API_BASE } from '../../utils/helpers';

const CHAT_STORAGE_KEY = 'maazoud_admin_ai_chat_v1';
const SESSION_STORAGE_KEY = 'maazoud_admin_ai_session_id';
const MAX_PERSISTED_MESSAGES = 30;

const TOOL_LABELS = {
  get_sales_and_profit_analytics: 'Sales & Profit',
  search_orders: 'Orders',
  get_products_and_inventory: 'Inventory',
  get_expenses_and_ads: 'Expenses & Ads',
  get_leads_and_content_overview: 'Leads & Content'
};

const QUICK_PROMPTS = [
  'Aaj ki sales, profit aur orders summary do',
  'Kaunse products low stock ya out of stock hain?',
  'Is mahine ka RTO rate aur pending COD check karo',
  'Ad spend, expenses aur net profit analyze karo',
  'Pending abandoned leads kitne hain?'
];

const WELCOME_MESSAGE = {
  id: 'welcome',
  isBot: true,
  text:
    'Salam! Main **Maaz Oud AI Copilot** hoon.\n\nMujhse **sales, net profit, orders, RTO, stock, expenses, ads ROAS, ya abandoned leads** ke baare mein kuch bhi poochhein — main live Supabase database dekh kar analyze karke jawab dunga.',
  options: QUICK_PROMPTS
};

function getOrCreateSessionId() {
  if (typeof window === 'undefined') return 'admin_ssr';
  let id = window.sessionStorage.getItem(SESSION_STORAGE_KEY);
  if (!id || id.length < 12) {
    id = window.crypto?.randomUUID
      ? `admin_${window.crypto.randomUUID().replace(/-/g, '')}`
      : `admin_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
    window.sessionStorage.setItem(SESSION_STORAGE_KEY, id);
  }
  return id;
}

export default function AdminChatbot({ user }) {
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState(() => {
    if (typeof window === 'undefined') return [WELCOME_MESSAGE];
    try {
      const raw = window.sessionStorage.getItem(CHAT_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // Ignore invalid stored state
    }
    return [WELCOME_MESSAGE];
  });
  const [input, setInput] = useState('');
  const [isThinking, setIsThinking] = useState(false);
  const [copiedId, setCopiedId] = useState(null);
  const [sessionId, setSessionId] = useState('');

  const chatEndRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    setSessionId(getOrCreateSessionId());
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      window.sessionStorage.setItem(
        CHAT_STORAGE_KEY,
        JSON.stringify(messages.slice(-MAX_PERSISTED_MESSAGES))
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [messages]);

  useEffect(() => {
    if (isOpen) {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
      setTimeout(() => inputRef.current?.focus(), 120);
    }
  }, [isOpen, messages, isThinking]);

  const sendMessage = async (textOverride = null) => {
    const cleanText = (textOverride !== null ? textOverride : input).trim();
    if (!cleanText || isThinking) return;

    if (textOverride === null) setInput('');

    const userMsg = {
      id: `user_${Date.now()}`,
      isBot: false,
      text: cleanText
    };

    setMessages(prev => [
      ...prev.map(m => (m.id === 'welcome' ? { ...m, options: null } : m)),
      userMsg
    ]);
    setIsThinking(true);

    try {
      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token;
      if (!token) {
        throw new Error('Admin session expired. Please refresh or log in again.');
      }

      const currentSessionId = sessionId || getOrCreateSessionId();
      const res = await fetch(`${API_BASE}/api/admin-ai`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          message: cleanText,
          sessionId: currentSessionId
        })
      });

      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || 'Could not reach Maaz Oud AI right now.');
      }

      setMessages(prev => [
        ...prev,
        {
          id: `bot_${Date.now()}`,
          isBot: true,
          text: data.reply,
          toolsUsed: Array.isArray(data.toolsUsed) ? data.toolsUsed : []
        }
      ]);
    } catch (err) {
      setMessages(prev => [
        ...prev,
        {
          id: `err_${Date.now()}`,
          isBot: true,
          isError: true,
          text: `⚠️ ${err?.message || 'Connection issue with AI service. Check that the Maaz Oud API server is running.'}`
        }
      ]);
    } finally {
      setIsThinking(false);
    }
  };

  const handleReset = async () => {
    setMessages([WELCOME_MESSAGE]);
    setInput('');
    if (typeof window !== 'undefined') {
      window.sessionStorage.removeItem(CHAT_STORAGE_KEY);
    }
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token;
      if (token) {
        fetch(`${API_BASE}/api/admin-ai`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`
          },
          body: JSON.stringify({
            action: 'reset',
            sessionId: sessionId || getOrCreateSessionId()
          })
        }).catch(() => {});
      }
    } catch {
      // Ignore reset network errors
    }
  };

  const handleCopy = async (id, text) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(prev => (prev === id ? null : prev)), 2000);
    } catch {
      // Ignore clipboard restriction
    }
  };

  if (!user) return null;

  return (
    <>
      {/* Floating Trigger Button */}
      <button
        type="button"
        onClick={() => setIsOpen(prev => !prev)}
        aria-label={isOpen ? 'Close Maaz Oud AI Assistant' : 'Open Maaz Oud AI Assistant'}
        className={`fixed bottom-4 right-4 sm:bottom-6 sm:right-6 z-40 inline-flex items-center gap-2.5 px-4 py-3 rounded-full shadow-2xl border transition-all cursor-pointer ${
          isOpen
            ? 'bg-stone-900 text-white border-stone-700 hover:bg-black'
            : 'bg-black text-white border-[#8c6239]/60 hover:bg-[#8c6239] hover:border-[#8c6239]'
        }`}
      >
        {isOpen ? <FiX size={18} /> : <FiCpu size={18} className="text-[#d4a373]" />}
        <span className="text-xs font-bold uppercase tracking-wider">
          {isOpen ? 'Close AI' : 'Ask Maaz AI'}
        </span>
      </button>

      {/* Chat Panel */}
      {isOpen && (
        <div
          role="dialog"
          aria-label="Maaz Oud AI Copilot"
          className="fixed bottom-18 right-3 left-3 sm:left-auto sm:right-6 sm:bottom-20 z-50 sm:w-[440px] h-[560px] max-h-[calc(100dvh-6.5rem)] bg-white rounded-2xl shadow-[0_24px_60px_-15px_rgba(0,0,0,0.35)] border border-stone-200 flex flex-col overflow-hidden"
        >
          {/* Header */}
          <div className="bg-black text-white px-4 py-3.5 flex items-center justify-between border-b border-stone-800 shrink-0">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-full bg-[#8c6239] text-white flex items-center justify-center shrink-0 shadow-xs">
                <FiCpu size={17} />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <h2 className="text-sm font-bold tracking-wide truncate">Maaz Oud AI Copilot</h2>
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse shrink-0" />
                </div>
                <p className="text-[10px] text-stone-400 uppercase tracking-widest truncate">
                  Gemini • Live Supabase Intelligence
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              {messages.length > 1 && (
                <button
                  type="button"
                  onClick={handleReset}
                  title="Reset chat"
                  aria-label="Reset conversation"
                  className="p-2 rounded-full text-stone-400 hover:text-white hover:bg-stone-800 transition-colors cursor-pointer"
                >
                  <FiRotateCcw size={15} />
                </button>
              )}
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                aria-label="Close AI assistant"
                className="p-2 rounded-full text-stone-400 hover:text-white hover:bg-stone-800 transition-colors cursor-pointer"
              >
                <FiX size={17} />
              </button>
            </div>
          </div>

          {/* Messages */}
          <div className="flex-1 overflow-y-auto p-4 bg-stone-50 space-y-3.5">
            {messages.map((m, idx) => (
              <div
                key={m.id || idx}
                className={`flex flex-col ${m.isBot ? 'items-start' : 'items-end'}`}
              >
                <div
                  className={`max-w-[92%] rounded-2xl px-3.5 py-2.5 text-[13px] leading-relaxed ${
                    m.isBot
                      ? m.isError
                        ? 'bg-red-50 border border-red-200 text-red-700'
                        : 'bg-white border border-stone-200 text-stone-800 shadow-2xs'
                      : 'bg-black text-white shadow-2xs whitespace-pre-line'
                  }`}
                >
                  {m.isBot ? (
                    <>
                      <ReactMarkdown
                        components={{
                          p: ({ children }) => <p className="mb-2 last:mb-0">{children}</p>,
                          ul: ({ children }) => <ul className="list-disc pl-4 mb-2 space-y-1 last:mb-0">{children}</ul>,
                          ol: ({ children }) => <ol className="list-decimal pl-4 mb-2 space-y-1 last:mb-0">{children}</ol>,
                          li: ({ children }) => <li className="leading-snug">{children}</li>,
                          strong: ({ children }) => <strong className="font-bold text-stone-950">{children}</strong>,
                          code: ({ children }) => (
                            <code className="px-1.5 py-0.5 rounded bg-stone-100 text-[#8c6239] text-[11px] font-mono">
                              {children}
                            </code>
                          ),
                          table: ({ children }) => (
                            <div className="overflow-x-auto my-2 rounded-lg border border-stone-200">
                              <table className="w-full text-[11px] text-left border-collapse">{children}</table>
                            </div>
                          ),
                          th: ({ children }) => (
                            <th className="bg-stone-100 px-2.5 py-1.5 font-bold text-stone-800 border-b border-stone-200">
                              {children}
                            </th>
                          ),
                          td: ({ children }) => (
                            <td className="px-2.5 py-1.5 border-b border-stone-100 text-stone-700">{children}</td>
                          )
                        }}
                      >
                        {m.text}
                      </ReactMarkdown>

                      {((Array.isArray(m.toolsUsed) && m.toolsUsed.length > 0) || (!m.isError && m.id !== 'welcome')) && (
                        <div className="mt-2 pt-1.5 border-t border-stone-100 flex items-center justify-between gap-2 flex-wrap">
                          <div className="flex items-center gap-1 flex-wrap">
                            {(m.toolsUsed || []).map(tool => (
                              <span
                                key={tool}
                                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-stone-100 text-[9px] font-semibold uppercase tracking-wider text-stone-600"
                              >
                                <FiDatabase size={9} className="text-[#8c6239]" />
                                {TOOL_LABELS[tool] || tool}
                              </span>
                            ))}
                          </div>
                          {!m.isError && m.id !== 'welcome' && (
                            <button
                              type="button"
                              onClick={() => handleCopy(m.id, m.text)}
                              className="inline-flex items-center gap-1 text-[10px] font-medium text-stone-400 hover:text-stone-700 cursor-pointer ml-auto"
                            >
                              {copiedId === m.id ? (
                                <>
                                  <FiCheck size={11} className="text-emerald-600" />
                                  <span className="text-emerald-600">Copied</span>
                                </>
                              ) : (
                                <>
                                  <FiCopy size={11} />
                                  <span>Copy</span>
                                </>
                              )}
                            </button>
                          )}
                        </div>
                      )}
                    </>
                  ) : (
                    m.text
                  )}
                </div>

                {m.options && (
                  <div className="flex flex-wrap gap-1.5 mt-2.5">
                    {m.options.map((opt, oIdx) => (
                      <button
                        key={oIdx}
                        type="button"
                        onClick={() => sendMessage(opt)}
                        className="text-[11px] font-semibold px-3 py-1.5 rounded-full bg-white border border-stone-200 text-stone-800 hover:bg-black hover:text-white hover:border-black transition-colors cursor-pointer text-left shadow-2xs"
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))}

            {isThinking && (
              <div className="flex items-start">
                <div className="bg-white border border-stone-200 rounded-2xl px-3.5 py-2.5 shadow-2xs flex items-center gap-2 text-xs text-stone-500">
                  <FiMessageSquare size={13} className="text-[#8c6239] animate-pulse" />
                  <span>Analyzing live database...</span>
                </div>
              </div>
            )}

            <div ref={chatEndRef} />
          </div>

          {/* Input Form */}
          <form
            onSubmit={e => {
              e.preventDefault();
              sendMessage();
            }}
            className="p-3 bg-white border-t border-stone-200 flex items-center gap-2 shrink-0"
          >
            <input
              ref={inputRef}
              type="text"
              value={input}
              disabled={isThinking}
              onChange={e => setInput(e.target.value)}
              placeholder="Ask about sales, profit, orders, stock, ads..."
              className="flex-1 px-3.5 py-2.5 rounded-xl bg-stone-50 border border-stone-200 text-xs text-stone-900 placeholder:text-stone-400 focus:outline-none focus:border-[#8c6239]"
            />
            <button
              type="submit"
              disabled={isThinking || !input.trim()}
              aria-label="Send message"
              className="p-2.5 rounded-xl bg-[#8c6239] hover:bg-black disabled:opacity-40 text-white transition-colors cursor-pointer disabled:cursor-not-allowed shrink-0"
            >
              <FiSend size={15} />
            </button>
          </form>
        </div>
      )}
    </>
  );
}
