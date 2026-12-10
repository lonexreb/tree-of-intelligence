/** Algorithm 1, Kingma & Ba, arXiv:1412.6980v9 p.2, for a single coordinate. */
export interface AdamState { t: number; theta: number; m: number; v: number; }
export interface AdamOptions { alpha: number; beta1: number; beta2: number; epsilon: number; }
export interface AdamStep extends AdamState { gradient: number; mHat: number; vHat: number; delta: number; }
export const ADAM_DEFAULTS: Readonly<AdamOptions> = Object.freeze({ alpha:0.001, beta1:0.9, beta2:0.999, epsilon:1e-8 });
export const bowlLoss = (theta: number) => theta * theta / 2;

/** Pure scalar update; the caller supplies the derivative at the OLD parameter. */
export function adamStep(state: AdamState, gradient: number, options: Partial<AdamOptions> = {}): AdamStep {
  const { alpha, beta1, beta2, epsilon } = { ...ADAM_DEFAULTS, ...options };
  if (!Number.isSafeInteger(state.t) || state.t < 0 || state.t >= Number.MAX_SAFE_INTEGER ||
      ![state.theta,state.m,state.v,gradient,alpha,beta1,beta2,epsilon].every(Number.isFinite) || state.v < 0 ||
      alpha <= 0 || epsilon <= 0 || beta1 < 0 || beta1 >= 1 || beta2 < 0 || beta2 >= 1) {
    throw new RangeError("Adam requires finite state, t >= 0, v >= 0, positive alpha/epsilon and 0 <= beta < 1.");
  }
  const t = state.t + 1;
  const m = beta1 * state.m + (1 - beta1) * gradient;
  const v = beta2 * state.v + (1 - beta2) * gradient * gradient;
  const mHat = m / (1 - beta1 ** t);
  const vHat = v / (1 - beta2 ** t);
  const delta = alpha * mHat / (Math.sqrt(vHat) + epsilon);
  const theta = state.theta - delta;
  if (![m,v,mHat,vHat,delta,theta].every(Number.isFinite)) throw new RangeError("Adam update overflowed.");
  return { t,theta,m,v,gradient,mHat,vHat,delta };
}
