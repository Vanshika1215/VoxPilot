import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../api/client';

const SpeechRecognitionAPI =
  typeof window !== 'undefined'
    ? window.SpeechRecognition || window.webkitSpeechRecognition
    : null;

export function useVoice({ language = 'auto', preferWhisper = false, onFinalTranscript }) {
  const [isListening, setIsListening] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [interimText, setInterimText] = useState('');
  const [voiceError, setVoiceError] = useState(null);

  const recognitionRef = useRef(null);
  const mediaRecorderRef = useRef(null);
  const mediaStreamRef = useRef(null);
  const chunksRef = useRef([]);
  const finalTranscriptRef = useRef('');

  const webSpeechSupported = Boolean(SpeechRecognitionAPI);
  const mediaRecorderSupported =
    typeof navigator !== 'undefined' && Boolean(navigator.mediaDevices?.getUserMedia);
  const ttsSupported = typeof window !== 'undefined' && 'speechSynthesis' in window;

  const stopTracks = useCallback(() => {
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
  }, []);

  const stopListening = useCallback(() => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        // ignore
      }
    }
    setIsListening(false);
  }, []);

  const startWebSpeech = useCallback(() => {
    if (!SpeechRecognitionAPI) {
      setVoiceError('Browser speech recognition is unavailable here. Use Whisper mode or type below.');
      return;
    }
    setVoiceError(null);
    setInterimText('');
    finalTranscriptRef.current = '';

    const recognition = new SpeechRecognitionAPI();
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;
    // en-IN handles English + Hinglish naturally; hi-IN handles pure Hindi
    recognition.lang = language === 'hi' ? 'hi-IN' : language === 'en' ? 'en-US' : 'en-IN';

    recognition.onstart = () => setIsListening(true);

    recognition.onresult = (event) => {
      let interim = '';
      let finalStr = '';
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const transcript = event.results[i][0]?.transcript || '';
        if (event.results[i].isFinal) {
          finalStr += transcript;
        } else {
          interim += transcript;
        }
      }
      if (finalStr) {
        finalTranscriptRef.current = `${finalTranscriptRef.current} ${finalStr}`.trim();
      }
      setInterimText((finalTranscriptRef.current + ' ' + interim).trim());
    };

    recognition.onerror = (event) => {
      const errMap = {
        'not-allowed': 'Microphone permission denied. Allow mic access in your browser or type your command.',
        'no-speech': 'No speech detected. Try speaking closer to the mic.',
        'audio-capture': 'No microphone device found.',
        network: 'Speech recognition network error. Try Whisper mode or type your command.',
      };
      setVoiceError(errMap[event.error] || `Voice error: ${event.error}`);
      setIsListening(false);
    };

    recognition.onend = () => {
      setIsListening(false);
      const result = finalTranscriptRef.current.trim();
      setInterimText('');
      if (result) {
        onFinalTranscript?.(result, language);
      }
    };

    recognitionRef.current = recognition;
    recognition.start();
  }, [language, onFinalTranscript]);

  const startWhisperRecording = useCallback(async () => {
    if (!mediaRecorderSupported) {
      setVoiceError('Microphone recording is not supported in this browser.');
      return;
    }
    setVoiceError(null);
    setInterimText('Listening... click orb again to stop');
    chunksRef.current = [];

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : 'audio/webm';
      const recorder = new MediaRecorder(stream, { mimeType });

      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunksRef.current.push(e.data);
      };

      recorder.onstop = async () => {
        stopTracks();
        setIsListening(false);
        setInterimText('');
        const blob = new Blob(chunksRef.current, { type: mimeType });
        if (blob.size < 400) {
          setVoiceError('Recording was too short. Please try again.');
          return;
        }
        setIsTranscribing(true);
        try {
          const res = await api.transcribe(blob, language);
          if (res.text) {
            onFinalTranscript?.(res.text, res.language || language);
          } else {
            setVoiceError('Could not detect speech in audio.');
          }
        } catch (err) {
          setVoiceError(err.message || 'Transcription failed.');
        } finally {
          setIsTranscribing(false);
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsListening(true);
    } catch (err) {
      stopTracks();
      setIsListening(false);
      setInterimText('');
      setVoiceError(err?.message || 'Microphone access failed.');
    }
  }, [language, mediaRecorderSupported, onFinalTranscript, stopTracks]);

  const toggleListening = useCallback(() => {
    if (isListening) {
      stopListening();
      return;
    }
    if (preferWhisper || !webSpeechSupported) {
      startWhisperRecording();
    } else {
      startWebSpeech();
    }
  }, [isListening, preferWhisper, startWebSpeech, startWhisperRecording, stopListening, webSpeechSupported]);

  const stopSpeaking = useCallback(() => {
    if (ttsSupported) {
      window.speechSynthesis.cancel();
    }
    setIsSpeaking(false);
  }, [ttsSupported]);

  const speak = useCallback(
    (text, lang = 'en') => {
      if (!ttsSupported || !text) return;
      try {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.lang = lang === 'hi' ? 'hi-IN' : 'en-IN';
        utterance.rate = 1.03;
        utterance.pitch = 1.0;

        const voices = window.speechSynthesis.getVoices();
        if (voices.length > 0) {
          const preferred =
            voices.find((v) => v.lang.toLowerCase().startsWith(lang === 'hi' ? 'hi' : 'en-in')) ||
            voices.find((v) => v.lang.toLowerCase().startsWith(lang === 'hi' ? 'hi' : 'en'));
          if (preferred) utterance.voice = preferred;
        }

        utterance.onstart = () => setIsSpeaking(true);
        utterance.onend = () => setIsSpeaking(false);
        utterance.onerror = () => setIsSpeaking(false);
        window.speechSynthesis.speak(utterance);
      } catch {
        setIsSpeaking(false);
      }
    },
    [ttsSupported]
  );

  useEffect(() => {
    return () => {
      stopListening();
      stopTracks();
      stopSpeaking();
    };
  }, [stopListening, stopSpeaking, stopTracks]);

  return {
    isListening,
    isTranscribing,
    isSpeaking,
    interimText,
    voiceError,
    clearVoiceError: () => setVoiceError(null),
    toggleListening,
    speak,
    stopSpeaking,
    webSpeechSupported,
    mediaRecorderSupported,
    ttsSupported,
  };
}
