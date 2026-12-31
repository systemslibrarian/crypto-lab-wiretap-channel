import type { Channels, DistillationRun } from '../maurer/satellite';

/** The last advantage-distillation run, shared by Exhibit 4 (Maurer) and Exhibit 5 (reconcile and amplify). */
export interface MaurerState {
  readonly channels: Channels;
  readonly N: number;
  readonly run: DistillationRun;
  /** Identifies this run; Exhibit 5 retires its result when the run it used is replaced. */
  readonly id: number;
}

type Listener = () => void;

class Store {
  maurer: MaurerState | null = null;
  private seq = 0;
  private listeners: Listener[] = [];
  setMaurer(state: Omit<MaurerState, 'id'>): MaurerState {
    this.maurer = { ...state, id: ++this.seq };
    for (const l of this.listeners) l();
    return this.maurer;
  }
  clearMaurer(): void {
    this.maurer = null;
    for (const l of this.listeners) l();
  }
  onChange(l: Listener): void {
    this.listeners.push(l);
  }
}

export const store = new Store();
