import test from "node:test";
import assert from "node:assert/strict";
import { adamStep, bowlLoss, ADAM_DEFAULTS, type AdamState } from "../../shared/adam_math.ts";

const near = (actual: number, expected: number, tolerance = 1e-12) => assert.ok(Math.abs(actual-expected) < tolerance, `${actual} != ${expected}`);

test("Adam first step removes zero-initialization bias and uses epsilon outside the square root", () => {
  const initial = {t:0,theta:2,m:0,v:0};
  const next = adamStep(initial,2,{alpha:0.1});
  near(next.m,0.2); near(next.v,0.004);
  near(next.mHat,2); near(next.vHat,4);
  near(next.delta,0.1 * 2 / (2 + 1e-8));
  near(next.theta,1.9000000005);
  assert.deepEqual(initial,{t:0,theta:2,m:0,v:0});
  near(bowlLoss(next.theta),1.80500000095);
  assert.equal(ADAM_DEFAULTS.alpha,0.001);
});

test("opposite signed gradients can cancel the first moment while the second moment stays positive", () => {
  const first = adamStep({t:0,theta:2,m:0,v:0},2,{alpha:0.1,beta1:0.5,beta2:0.5});
  const next = adamStep(first,-1,{alpha:0.1,beta1:0.5,beta2:0.5});
  assert.equal(next.t,2); assert.equal(next.m,0); assert.equal(next.v,1.5);
  assert.equal(next.mHat,0); assert.equal(next.vHat,2);
  assert.equal(next.delta,0); assert.equal(next.theta,first.theta);
});

test("a constant gradient has constant bias-corrected moments at every step", () => {
  let state: AdamState = {t:0,theta:2,m:0,v:0};
  for (let t=1;t<=10;t++) {
    const next = adamStep(state,2,{alpha:0.1});
    near(next.mHat,2); near(next.vHat,4);
    near(next.theta,2 - t * 0.1 * 2 / (2 + 1e-8));
    state = next;
  }
});

test("zero gradients are stationary and negative gradients reverse the update", () => {
  const zero = adamStep({t:0,theta:0,m:0,v:0},0);
  assert.equal(zero.theta,0); assert.equal(zero.delta,0);
  const negative = adamStep({t:0,theta:-2,m:0,v:0},-2,{alpha:0.1});
  near(negative.theta,-1.9000000005); near(negative.mHat,-2); near(negative.vHat,4);
});

test("invalid hyperparameters and overflowing gradients cannot produce a misleading diagram", () => {
  const initial = {t:0,theta:2,m:0,v:0};
  for (const options of [{beta1:1},{beta2:-0.1},{alpha:0},{epsilon:0},{alpha:Infinity}]) {
    assert.throws(() => adamStep(initial,2,options),RangeError);
  }
  assert.throws(() => adamStep({...initial,t:0.5},2),RangeError);
  assert.throws(() => adamStep(initial,Number.MAX_VALUE),RangeError);
});
