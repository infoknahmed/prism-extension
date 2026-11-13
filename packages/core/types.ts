export interface Constraint {
  id: string;
  text: string;
  type: string;
}

export interface Turn {
  prompt: string;
  constraints: Constraint[];
  response: string;
  model: string;
}

export interface Finding {
  id: string;
  severity: string;
  message: string;
  attribution?: string;
}
