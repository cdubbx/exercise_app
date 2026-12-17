import {beginUsageAction, withUsageAction} from '../services/usageAnalytics';
import React, {createContext, useContext, useEffect, useRef, useState} from 'react';
import {Alert} from 'react-native';
import {API_URL, apiFetch, readResponse} from '../services/api';
import {useUserContext} from '../hooks/auth';
import {CalendarWorkoutAction, ChatMessage} from '../interfaces/interfaces';

interface ChatError {message: string; unavailable: boolean}
interface ChatContextValue {
  messages: ChatMessage[];
  loading: boolean;
  error: ChatError | null;
  sendMessage: (content: string) => Promise<boolean>;
  retryMessage: () => Promise<boolean>;
  addWorkoutToCalendar: (messageId: string) => Promise<void>;
  clearConversation: () => void;
}
const ChatContext = createContext<ChatContextValue | undefined>(undefined);

export const ChatProvider: React.FC<{children: React.ReactNode}> = ({children}) => {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<ChatError | null>(null);
  const busy = useRef(false);
  const generation = useRef(0);
  const sequence = useRef(0);
  const failedQuery = useRef('');
  const calendarAdds = useRef(new Set<string>());
  const sharingAllowed = useRef(false);
  const {user} = useUserContext();
  const clearConversation = () => {
    generation.current++;
    busy.current = false;
    failedQuery.current = '';
    sharingAllowed.current = false;
    setMessages([]); setError(null); setLoading(false);
  };
  useEffect(() => {
    const activeGeneration = generation;
    activeGeneration.current++;
    busy.current = false;
    failedQuery.current = '';
    sharingAllowed.current = false;
    setMessages([]); setError(null); setLoading(false);
    return () => { activeGeneration.current++; };
  }, [user?.id]);

  const send = async (content: string, appendUser: boolean) => {
    const query = content.trim();
    if (busy.current || !query) { return false; }
    busy.current = true;
    const version = generation.current;
    if (!sharingAllowed.current) {
      const allowed = await new Promise<boolean>(resolve => Alert.alert(
        'Share this chat with OpenAI?',
        'Exercise Bot shares your messages, recent chat history, planned exercises (days, times, muscle groups, sets and reps), and a pseudonymous account identifier with OpenAI to personalize replies. Anything personal you type is included. Avoid sharing sensitive information. Allow sharing for this conversation?',
        [{text: 'Not now', style: 'cancel', onPress: () => resolve(false)},
          {text: 'Allow and send', onPress: () => resolve(true)}],
        {cancelable: true, onDismiss: () => resolve(false)},
      ));
      if (version !== generation.current) { return false; }
      if (!allowed) { busy.current = false; return false; }
      sharingAllowed.current = true;
    }
    setError(null); setLoading(true); failedQuery.current = '';
    if (appendUser) {
      setMessages(previous => [...previous, {id: `user-${++sequence.current}`, role: 'user', content: query, timestamp: Date.now()}]);
    }
    const priorMessages = !appendUser && messages[messages.length - 1]?.role === 'user' && messages[messages.length - 1]?.content === query
      ? messages.slice(0, -1)
      : messages;
    const conversation = priorMessages.slice(-12).map(message => ({role: message.role, content: message.content}));
    let unavailable = false;
    const finishAnalytics = beginUsageAction('chatbot', 'send_message');
    try {
      const response = await apiFetch(`${API_URL}/gpt-chat/`, {
        method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({query, conversation, share_planned_workouts: true}),
      });
      unavailable = response.status === 503;
      const data = await readResponse(response);
      if (version !== generation.current) { return false; }
      if (typeof data.gpt_response !== 'string' || !data.gpt_response.trim()) {
        throw new Error('No reply came through. Please try again.');
      }
      finishAnalytics(true);
      setMessages(previous => [...previous, {
        id: `assistant-${++sequence.current}`, role: 'assistant', content: data.gpt_response,
        exercises: Array.isArray(data.exercises) ? data.exercises : [],
        calendarAction: isCalendarWorkoutAction(data.calendar_action) ? data.calendar_action : undefined,
        calendarActionStatus: isCalendarWorkoutAction(data.calendar_action) ? 'idle' : undefined,
        timestamp: Date.now(),
      }]);
    } catch (failure) {
      finishAnalytics(false);
      if (version !== generation.current) { return false; }
      failedQuery.current = query;
      setError({message: failure instanceof Error ? failure.message : 'Could not send your question. Please try again.', unavailable});
      return false;
    } finally {
      if (version === generation.current) { busy.current = false; setLoading(false); }
    }
    return true;
  };
  const addWorkoutToCalendar = async (messageId: string) => {
    const message = messages.find(item => item.id === messageId);
    const action = message?.calendarAction;
    if (!action || calendarAdds.current.has(messageId) || message?.calendarActionStatus === 'added') return;
    calendarAdds.current.add(messageId);
    setMessages(previous => previous.map(item => item.id === messageId ? {...item, calendarActionStatus: 'saving'} : item));
    try {
      await withUsageAction('ai_scheduling', 'schedule_suggestion', async () => readResponse(await apiFetch(`${API_URL}/plannedWorkouts/`, {
        method: 'POST', headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({workouts: action.workouts.map(item => ({exercise: item.exercise, day: action.day, time_of_day: action.time_of_day, reps: item.reps, sets: item.sets}))}),
      })));
      setMessages(previous => previous.map(item => item.id === messageId ? {...item, calendarActionStatus: 'added'} : item));
    } catch {
      setMessages(previous => previous.map(item => item.id === messageId ? {...item, calendarActionStatus: 'error'} : item));
    } finally {
      calendarAdds.current.delete(messageId);
    }
  };
  return <ChatContext.Provider value={{messages, loading, error, sendMessage: content => send(content, content.trim() !== failedQuery.current), retryMessage: () => send(failedQuery.current, false), addWorkoutToCalendar, clearConversation}}>
    {children}
  </ChatContext.Provider>;
};

function isCalendarWorkoutAction(value: unknown): value is CalendarWorkoutAction {
  if (!value || typeof value !== 'object') return false;
  const action = value as CalendarWorkoutAction;
  return typeof action.day === 'string' && ['Morning', 'Afternoon', 'Evening', 'Anytime'].includes(action.time_of_day) && Array.isArray(action.workouts) && action.workouts.length > 0
    && action.workouts.every(item => typeof item.exercise?.id === 'string' && typeof item.exercise?.name === 'string'
      && Number.isInteger(item.reps) && Number.isInteger(item.sets));
}
export const useChat = () => {
  const context = useContext(ChatContext);
  if (!context) { throw new Error('useChat must be used inside ChatProvider'); }
  return context;
};
