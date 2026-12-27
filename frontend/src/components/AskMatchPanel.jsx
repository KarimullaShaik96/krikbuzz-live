import React, { useState } from 'react';
import { Sparkles, Send, Mic, MicOff, Volume2, Database } from 'lucide-react';
import toast from 'react-hot-toast';
import { matchApi, extractErrorMessage } from '../services/api';

const SUGGESTED_QUESTIONS = [
  'Who is the top scorer?',
  'What is the current score?',
  'How many wickets have fallen?',
  'What is the current run rate?',
  'Who is currently batting?',
  'Who is bowling?',
  'How many runs were scored in the previous over?',
  'What is the highest partnership?',
];

export const AskMatchPanel = ({ matchId = 'demo' }) => {
  const [question, setQuestion] = useState('');
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(false);
  const [listening, setListening] = useState(false);

  const ask = async (qText) => {
    const clean = (qText ?? question).trim();
    if (!clean) return;

    setLoading(true);
    setQuestion('');
    const entryId = Date.now();
    setHistory((prev) => [...prev, { id: entryId, question: clean, answer: null, loading: true }]);

    try {
      const data = await matchApi.askMatch(matchId, clean);
      setHistory((prev) =>
        prev.map((item) =>
          item.id === entryId
            ? { ...item, answer: data.answer, source: data.source, loading: false }
            : item
        )
      );
    } catch (err) {
      const msg = extractErrorMessage(err, 'Could not answer your question right now.');
      setHistory((prev) =>
        prev.map((item) =>
          item.id === entryId
            ? { ...item, answer: msg, source: 'error', loading: false }
            : item
        )
      );
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  // Bonus 4: Voice Ask the Match (Web Speech API)
  const startVoiceInput = () => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      toast.error('Voice recognition is not supported in this browser.');
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.lang = 'en-US';
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    setListening(true);
    recognition.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript;
      if (transcript) {
        setQuestion(transcript);
        ask(transcript);
      }
      setListening(false);
    };
    recognition.onerror = () => {
      setListening(false);
      toast.error('Could not capture voice input.');
    };
    recognition.onend = () => setListening(false);
    recognition.start();
  };

  const speakAnswer = (text) => {
    if (!('speechSynthesis' in window)) {
      toast.error('Speech synthesis is not supported in this browser.');
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = 1.02;
    window.speechSynthesis.speak(utterance);
  };

  return (
    <div className="space-y-6">
      <div className="kb-card p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-2 text-xs font-medium text-live-400">
            <Database className="h-3.5 w-3.5" />
            Grounded in verified PostgreSQL match records — zero fabricated stats
          </div>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            ask(question);
          }}
          className="flex flex-col sm:flex-row gap-2.5"
        >
          <input
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Ask anything about the live match (e.g., Who is the top scorer?)"
            aria-label="Ask a match question"
            className="kb-input flex-1 py-3"
          />
          <div className="flex gap-2">
            <button
              type="button"
              onClick={startVoiceInput}
              disabled={loading}
              aria-label={listening ? 'Listening for question' : 'Ask with voice'}
              title="Voice Ask the Match"
              className={`kb-btn-secondary px-3.5 py-3 ${listening ? 'border-live-500 text-live-400' : ''}`}
            >
              {listening ? <MicOff className="h-4 w-4 animate-pulse" /> : <Mic className="h-4 w-4" />}
            </button>
            <button type="submit" disabled={loading || !question.trim()} className="kb-btn-primary px-5 py-3">
              <Send className="h-4 w-4" />
              Ask
            </button>
          </div>
        </form>

        <div className="mt-4 flex flex-wrap gap-2">
          {SUGGESTED_QUESTIONS.map((q) => (
            <button
              key={q}
              type="button"
              onClick={() => ask(q)}
              disabled={loading}
              className="rounded-full border border-navy-700 bg-navy-950/70 px-3 py-1.5 text-xs text-slate-300 transition-colors hover:border-live-500/40 hover:text-live-400"
            >
              {q}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-4">
        {history.length === 0 ? (
          <div className="kb-card p-10 text-center space-y-2">
            <Sparkles className="mx-auto h-8 w-8 text-live-400/70" />
            <p className="text-sm font-medium text-slate-200">No questions asked yet</p>
            <p className="text-xs text-slate-400">
              Try clicking one of the suggested questions above, or test asking about the weather to verify hallucination protection.
            </p>
          </div>
        ) : (
          [...history].reverse().map((item) => (
            <div key={item.id} className="kb-card p-5 space-y-3">
              <div className="text-sm font-semibold text-white">Q: {item.question}</div>
              {item.loading ? (
                <div className="flex items-center gap-2 text-xs text-slate-400">
                  <span className="kb-live-dot" /> Querying verified match database...
                </div>
              ) : (
                <div className="rounded-xl border border-navy-700/80 bg-navy-950/70 p-4 space-y-2">
                  <p className="text-sm leading-relaxed text-slate-200">{item.answer}</p>
                  <div className="flex items-center justify-between text-[11px] text-slate-500">
                    <span className="uppercase tracking-wider">
                      Source: {item.source === 'gemini-grounded' ? 'Gemini AI (DB Grounded)' : item.source === 'database' ? 'Verified PostgreSQL' : item.source}
                    </span>
                    {item.source !== 'error' && (
                      <button
                        type="button"
                        onClick={() => speakAnswer(item.answer)}
                        className="inline-flex items-center gap-1 text-live-400 hover:underline"
                        aria-label="Read answer aloud"
                      >
                        <Volume2 className="h-3.5 w-3.5" /> Read aloud
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
};
