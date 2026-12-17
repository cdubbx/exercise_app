import {API_URL, apiFetch, readResponse} from './api';

export type Page<T> = {next: string | null; results: T[]};
export type CustomWorkout = {id: string; name: string};
export type Friend = {id: number; name: string; status: 'friends' | 'incoming' | 'outgoing'};
export type Trainer = {id: number; name: string; specialty: string; biography: string};

export function phase2Request<T>(path: string, method = 'GET', body?: object): Promise<T> {
  return apiFetch(`${API_URL}/phase2/${path}`, {
    method,
    ...(body ? {headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body)} : {}),
  }).then(readResponse);
}

export function loadPhase2Page<T>(url: string): Promise<Page<T>> {
  return apiFetch(url).then(readResponse);
}
