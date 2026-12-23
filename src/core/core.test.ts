// src/core/core.test.ts
// Fast deterministic unit tests for quaternion slerp, state dataset integrity, state machine, slide sim, and domain registry.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import type { StatesDataset, QuatTuple } from './types';
import {
  slerpQuat,
  normalizeQuat,
  quatAngleDegrees,
  sampleCyclePose,
} from './Interpolator';
import {
  createCycleState,
  selectStateIndex,
  stepCycleState,
  scrubTo,
  findStateIndexById,
} from './StateMachine';
import {
  createSlideState,
  startOrResumeSlide,
  stepSlideState,
  resetSlide,
  PAM_BP_POSITION,
} from './SlideSim';
import { DOMAIN_IDS, findDomainsForResidue } from './DomainRegistry';

const datasetPath = path.resolve(process.cwd(), 'public/data/states.json');
const dataset = JSON.parse(fs.readFileSync(datasetPath, 'utf-8')) as StatesDataset;

test('states.json contains all 7 SpCas9 PDB states in scientific order with unit quaternions', () => {
  const expectedIds = ['4CMQ', '4ZT0', '4UN3', '5F9R', '6O0X', '6O0Y', '6O0Z'];
  assert.deepEqual(
    dataset.states.map((s) => s.id),
    expectedIds,
  );
  for (const state of dataset.states) {
    for (const domainId of DOMAIN_IDS) {
      const q = state.domains[domainId].quat;
      const norm = Math.hypot(q[0], q[1], q[2], q[3]);
      assert.ok(
        Math.abs(norm - 1) < 0.005,
        `${state.id}.${domainId} quaternion norm should be ~1, got ${norm}`,
      );
    }
  }
});

test('slerpQuat preserves unit length and takes shortest hemisphere arc', () => {
  const a: QuatTuple = [0, 0, 0, 1];
  const bPos: QuatTuple = [0, Math.SQRT1_2, 0, Math.SQRT1_2]; // +90 deg around Y
  const bNeg: QuatTuple = [0, -Math.SQRT1_2, 0, -Math.SQRT1_2]; // same rotation, negated hemisphere

  const midPos = slerpQuat(a, bPos, 0.5);
  const midNeg = slerpQuat(a, bNeg, 0.5);

  assert.ok(Math.abs(Math.hypot(...midPos) - 1) < 1e-6);
  assert.ok(Math.abs(quatAngleDegrees(midPos, midNeg)) < 1e-3);
  assert.ok(Math.abs(quatAngleDegrees(a, midPos) - 45) < 0.01);
});

test('scrubbing from 4UN3 (checkpoint) to 6O0Y (post-catalytic) rotates HNH ~140 degrees', () => {
  const checkpointIdx = findStateIndexById(dataset.states, '4UN3');
  const postCatIdx = findStateIndexById(dataset.states, '6O0Y');
  assert.equal(checkpointIdx, 2);
  assert.equal(postCatIdx, 5);

  const poseStart = sampleCyclePose(dataset.states, checkpointIdx, checkpointIdx);
  const poseMid = sampleCyclePose(dataset.states, 3.5, checkpointIdx);
  const poseEnd = sampleCyclePose(dataset.states, postCatIdx, checkpointIdx);

  assert.ok(Math.abs(poseStart.hnhAngleFromCheckpointDeg) < 0.1);
  assert.ok(poseMid.hnhAngleFromCheckpointDeg > 40 && poseMid.hnhAngleFromCheckpointDeg < 110);
  assert.ok(
    poseEnd.hnhAngleFromCheckpointDeg > 134 && poseEnd.hnhAngleFromCheckpointDeg < 146,
    `Expected ~140 deg HNH rotation at 6O0Y (Zhu 2019), got ${poseEnd.hnhAngleFromCheckpointDeg}`,
  );
  assert.ok(Math.abs(Math.hypot(...normalizeQuat(poseMid.domains.HNH.quat)) - 1) < 1e-6);
});

test('state machine transitions smoothly and clamps scrub bounds', () => {
  let machine = createCycleState(2, 6);
  machine = selectStateIndex(machine, 5, 7);
  for (let i = 0; i < 40; i++) {
    machine = stepCycleState(machine, 0.05, 7);
  }
  assert.ok(Math.abs(machine.progress - 5) < 0.01);

  machine = scrubTo(machine, 99, 7);
  assert.equal(machine.progress, 6);
  machine = scrubTo(machine, -10, 7);
  assert.equal(machine.progress, 0);
});

test('1D slide simulation scans upstream DNA and automatically pauses on PAM (bp = 0)', () => {
  let slide = createSlideState();
  slide = startOrResumeSlide(slide);
  assert.equal(slide.active, true);
  assert.ok(slide.bpOffset < -10, 'Should start upstream when triggered at PAM');

  for (let i = 0; i < 120 && !slide.pausedOnPam; i++) {
    slide = stepSlideState(slide, 0.05);
  }
  assert.equal(slide.pausedOnPam, true, 'Slide simulation must pause automatically on PAM');
  assert.equal(slide.bpOffset, PAM_BP_POSITION);
  assert.equal(slide.pamLockStrength, 1);

  // Resume should clear PAM and continue scanning
  slide = startOrResumeSlide(slide);
  assert.equal(slide.pausedOnPam, false);
  assert.ok(slide.bpOffset > 0.5);

  slide = resetSlide(slide);
  assert.equal(slide.active, false);
  assert.equal(slide.bpOffset, 0);
});

test('DomainRegistry maps key SpCas9 residues to canonical Nishimasu/Chen structural domains', () => {
  assert.deepEqual(findDomainsForResidue(10), ['RuvC']); // catalytic Asp10
  assert.deepEqual(findDomainsForResidue(70), ['BH']); // Bridge Helix Arg70
  assert.deepEqual(findDomainsForResidue(128), ['REC1']); // REC1 scaffold
  assert.deepEqual(findDomainsForResidue(250), ['REC2']); // REC2 arm
  assert.deepEqual(findDomainsForResidue(661), ['REC3']); // high-fidelity Arg661
  assert.deepEqual(findDomainsForResidue(762), ['RuvC']); // catalytic Glu762
  assert.deepEqual(findDomainsForResidue(840), ['HNH']); // catalytic His840
  assert.deepEqual(findDomainsForResidue(983), ['RuvC']); // catalytic His983
  assert.deepEqual(findDomainsForResidue(1333), ['PI']); // PAM-reading Arg1333
});
