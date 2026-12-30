export type Page = 'home' | 'schedule' | 'assistant' | 'notes' | 'meals' | 'profile';
export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6;
export interface CampusProfile {
  nickname: string; schoolId: string; schoolName: string; campusArea: string;
  department: string; grade: string; assistantName: string;
}
export interface CampusEvent {
  id: string; scope: string; day: Weekday; time: string; title: string; detail: string;
  kind: 'class' | 'break' | 'personal' | 'assignment'; durationMinutes: number; dueDate?: string; date?: string;
}
export interface Meal {
  id: string; scope: string; name: string; price: number; category: 'rice' | 'noodles' | 'other';
  locationType: 'campus' | 'nearby'; venue: string; address: string; detail: string;
}
export interface Expense { id: string; scope: string; name: string; amount: number; date: string }
export interface StudyCard { id: string; question: string; answer: string; evidence?: string }
export interface Note {
  id: string; scope: string; title: string; subject: string; content: string; cards: StudyCard[]; updatedAt: string; summary?: string; generationSource?: 'ai'|'local';
}
export interface QuizAttempt { id: string; scope: string; finishedAt: string; total: number; correct: number; points: number; bestStreak: number }
export type EventProposal=Omit<CampusEvent,'id'|'scope'>;
export interface Message { id: string; role: 'assistant' | 'user'; text: string; source?: 'ai'|'local'; provider?:string; warning?:string; event?: EventProposal; eventStatus?: 'saved'|'dismissed' }
export interface AiStatus { configured:boolean; provider:string; model:string|null; requiresNonSensitiveConsent?:boolean }
export interface AiLecture { title:string; summary:string; cards:StudyCard[]; source:'ai'; provider?:string }
export interface AiReply { answer:string; event:EventProposal|null; source:'ai'; provider?:string; warning?:string }
export type MealTaste='any'|'hearty'|'spicy'|'light'|'noodles'|'budget';
export interface UserState {
  profile: CampusProfile | null; events: CampusEvent[]; notes: Note[]; meals: Meal[];
  expenses: Expense[]; favorites: string[]; attempts: QuizAttempt[]; weeklyBudget: number; mealTaste?: MealTaste;
}
export interface Account { id: string; email: string; name: string }
export interface Session { account: Account; revision: number; state: UserState }
export type Mutate = (update: (state: UserState) => UserState, message?: string) => Promise<boolean>;
