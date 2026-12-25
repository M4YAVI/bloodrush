import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { Enemy, LostParts } from './types';

export type ModelKey =
  | 'soldier'
  | 'knight'
  | 'barbarian'
  | 'mage'
  | 'rogue'
  | 'skeleton_warrior'
  | 'skeleton_minion'
  | 'skeleton_rogue'
  | 'skeleton_mage'
  | 'wolf'
  | 'imp';

interface LoadedTemplate {
  scene: THREE.Group;
  clips: THREE.AnimationClip[];
  scale: number;
  yOffset: number;
  facingY: number;
}

export interface GlbInstance {
  key: ModelKey;
  root: THREE.Group;
  model: THREE.Object3D;
  mixer: THREE.AnimationMixer;
  actions: Partial<Record<'idle' | 'walk' | 'run' | 'attack' | 'ranged' | 'cast' | 'death', THREE.AnimationAction>>;
  current: string;
  meshes: {
    head: THREE.Object3D[];
    armL: THREE.Object3D[];
    armR: THREE.Object3D[];
    legL: THREE.Object3D[];
    legR: THREE.Object3D[];
    body: THREE.Object3D[];
  };
  bones: {
    head?: THREE.Object3D;
    armL?: THREE.Object3D;
    armR?: THREE.Object3D;
    legL?: THREE.Object3D;
    legR?: THREE.Object3D;
    spine?: THREE.Object3D;
  };
  materials: THREE.MeshStandardMaterial[];
  baseColors: THREE.Color[];
  baseEmissive: THREE.Color[];
  prevLostMask: number;
  prevHp: number;
  scale: number;
  lastUsed: number;
}

const MODEL_META: Record<ModelKey, { url: string; targetH: number; facingY: number }> = {
  soldier: { url: '/models/soldier.glb', targetH: 63, facingY: -Math.PI / 2 },
  knight: { url: '/models/knight.glb', targetH: 64, facingY: Math.PI / 2 },
  barbarian: { url: '/models/barbarian.glb', targetH: 66, facingY: Math.PI / 2 },
  mage: { url: '/models/mage.glb', targetH: 63, facingY: Math.PI / 2 },
  rogue: { url: '/models/rogue.glb', targetH: 61, facingY: Math.PI / 2 },
  skeleton_warrior: { url: '/models/skeleton_warrior.glb', targetH: 66, facingY: Math.PI / 2 },
  skeleton_minion: { url: '/models/skeleton_minion.glb', targetH: 59, facingY: Math.PI / 2 },
  skeleton_rogue: { url: '/models/skeleton_rogue.glb', targetH: 59, facingY: Math.PI / 2 },
  skeleton_mage: { url: '/models/skeleton_mage.glb', targetH: 62, facingY: Math.PI / 2 },
  wolf: { url: '/models/animals/Wolf.gltf', targetH: 38, facingY: Math.PI / 2 },
  imp: { url: '/models/Imp.glb', targetH: 48, facingY: Math.PI / 2 },
};

function findClip(clips: THREE.AnimationClip[], candidates: string[]): THREE.AnimationClip | undefined {
  for (const name of candidates) {
    const exact = clips.find((c) => c.name === name);
    if (exact) return exact;
  }
  for (const name of candidates) {
    const low = name.toLowerCase();
    const fuzzy = clips.find((c) => c.name.toLowerCase().includes(low));
    if (fuzzy) return fuzzy;
  }
  return undefined;
}

export function modelKeyForEnemy(e: Enemy): ModelKey | null {
  switch (e.type) {
    // Zombies -> real animated Skeletons (tinted undead olive-green!)
    case 'walker':
      return 'skeleton_minion';
    case 'runner':
      return 'skeleton_rogue';
    case 'brute':
      return 'skeleton_warrior';
    // Modern & Military Soldiers -> real Mixamo rigged Soldier.glb!
    case 'gunman':
    case 'enforcer':
    case 'axis_soldier':
    case 'axis_heavy':
    case 'axis_officer':
    case 'ally_soldier':
    case 'ally_heavy':
      return 'soldier';
    // Ancient / Medieval -> KayKit Knight & Rogue!
    case 'footman':
    case 'knight':
    case 'shield':
      return 'knight';
    case 'archer':
    case 'xbow':
      return 'rogue';
    // Raiders & Frontier Cowboys
    case 'raider':
      return 'barbarian';
    case 'cowboy':
    case 'sheriff':
      return 'rogue';
    // Magic Order
    case 'witch':
    case 'wizard':
      return 'mage';
    case 'swordsman':
      return 'knight';
    // Demons & Demon King -> massive Skeleton Warriors & real Imp.glb!
    case 'imp':
      return 'imp';
    case 'demon':
    case 'demon_king':
      return 'skeleton_warrior';
    // Animals -> Ultimate Animated Animals glTF!
    case 'wolf':
      return 'wolf';
    // Other wild animals, dinosaurs & aliens use sculpted anatomical procedural rigs
    default:
      return null;
  }
}

export function tintForEnemy(e: Enemy): { color: number; mix: number; emissive?: number } | null {
  if (e.faction === 'zombie') return { color: 0x86a872, mix: 0.42, emissive: 0x0a1c08 };
  if (e.faction === 'ally') return { color: 0x5ef0b4, mix: 0.25 };
  if (e.faction === 'axis') return { color: 0xd94848, mix: 0.22 };
  if (e.faction === 'demon') return e.type === 'demon_king' ? { color: 0xff2e36, mix: 0.45, emissive: 0x450508 } : { color: 0xc93838, mix: 0.34, emissive: 0x260406 };
  if (e.faction === 'cowboy') return { color: 0xd6a056, mix: 0.24 };
  if (e.faction === 'magic') return { color: 0x9b6dff, mix: 0.2, emissive: 0x160a30 };
  if (e.faction === 'titan') return { color: 0xb8382c, mix: 0.45, emissive: 0x2a0806 };
  return null;
}

export function scaleMulForEnemy(e: Enemy): number {
  switch (e.type) {
    case 'titan_colossus':
      return 2.65;
    case 'titan_pure':
      return 1.95;
    case 'titan_abnormal':
      return 1.72;
    case 'brute':
      return 1.38;
    case 'demon_king':
      return 1.85;
    case 'demon':
      return 1.34;
    case 'knight':
    case 'enforcer':
    case 'axis_heavy':
    case 'ally_heavy':
      return 1.12;
    case 'imp':
      return 0.85;
    default:
      return 1.0;
  }
}

export class GlbCharacterPool {
  private loader = new GLTFLoader();
  private templates = new Map<ModelKey, LoadedTemplate>();
  private loading = new Set<ModelKey>();
  private failed = new Set<ModelKey>();

  preloadAll() {
    for (const key of Object.keys(MODEL_META) as ModelKey[]) {
      this.ensureLoaded(key);
    }
  }

  private ensureLoaded(key: ModelKey) {
    if (this.templates.has(key) || this.loading.has(key) || this.failed.has(key)) return;
    this.loading.add(key);
    const meta = MODEL_META[key];
    this.loader.load(
      meta.url,
      (gltf) => {
        this.loading.delete(key);
        const scene = gltf.scene;
        const box = new THREE.Box3().setFromObject(scene);
        const size = new THREE.Vector3();
        box.getSize(size);
        const scale = meta.targetH / Math.max(0.01, size.y);
        const yOffset = -box.min.y * scale;
        this.templates.set(key, {
          scene,
          clips: gltf.animations || [],
          scale,
          yOffset,
          facingY: meta.facingY,
        });
      },
      undefined,
      () => {
        this.loading.delete(key);
        this.failed.add(key);
      },
    );
  }

  has(key: ModelKey): boolean {
    return this.templates.has(key);
  }

  instantiate(key: ModelKey, scaleMul = 1, tint?: { color: number; mix: number; emissive?: number } | null): GlbInstance | null {
    const tpl = this.templates.get(key);
    if (!tpl) {
      this.ensureLoaded(key);
      return null;
    }

    const root = new THREE.Group();
    const model = cloneSkinned(tpl.scene);
    model.scale.setScalar(tpl.scale * scaleMul);
    model.position.y = tpl.yOffset * scaleMul;
    model.rotation.y = tpl.facingY;
    root.add(model);

    const meshes: GlbInstance['meshes'] = { head: [], armL: [], armR: [], legL: [], legR: [], body: [] };
    const bones: GlbInstance['bones'] = {};
    const materials: THREE.MeshStandardMaterial[] = [];
    const baseColors: THREE.Color[] = [];
    const baseEmissive: THREE.Color[] = [];
    const tintCol = tint ? new THREE.Color(tint.color) : null;

    model.traverse((obj) => {
      const n = (obj.name || '').toLowerCase();

      // Capture Mixamo / KayKit bones for collapsing severed limbs on single-mesh Soldier.glb
      if (obj.type === 'Bone' || /mixamorig/.test(n)) {
        if (!bones.head && (n.endsWith(':head') || n === 'head')) bones.head = obj;
        else if (!bones.armL && (n.includes('leftarm') || n === 'upperarm.l')) bones.armL = obj;
        else if (!bones.armR && (n.includes('rightarm') || n === 'upperarm.r')) bones.armR = obj;
        else if (!bones.legL && (n.includes('leftupleg') || n === 'upperleg.l')) bones.legL = obj;
        else if (!bones.legR && (n.includes('rightupleg') || n === 'upperleg.r')) bones.legR = obj;
        else if (!bones.spine && (n.endsWith(':spine') || n === 'spine')) bones.spine = obj;
      }

      if ((obj as THREE.Mesh).isMesh) {
        const m = obj as THREE.Mesh;
        m.castShadow = true;
        m.receiveShadow = true;
        m.frustumCulled = false;

        // Classify KayKit separate dismemberable limb/head meshes
        if (/head|jaw|eyes|hat|helmet|crest|visor/.test(n) && !n.includes('vanguard')) meshes.head.push(m);
        else if (/armleft/.test(n)) meshes.armL.push(m);
        else if (/armright/.test(n)) meshes.armR.push(m);
        else if (/legleft/.test(n)) meshes.legL.push(m);
        else if (/legright/.test(n)) meshes.legR.push(m);
        else if (/body|cloak|cape/.test(n)) meshes.body.push(m);

        // Clone material so each enemy can flash white/red independently when hit!
        const orig = m.material as THREE.MeshStandardMaterial;
        if (orig && orig.isMeshStandardMaterial) {
          const cloned = orig.clone();
          if (tintCol && tint) {
            cloned.color.lerp(tintCol, tint.mix);
          }
          if (tint?.emissive) {
            cloned.emissive.setHex(tint.emissive);
            cloned.emissiveIntensity = 0.7;
          }
          m.material = cloned;
          materials.push(cloned);
          baseColors.push(cloned.color.clone());
          baseEmissive.push(cloned.emissive.clone());
        }
      }
    });

    const mixer = new THREE.AnimationMixer(model);
    const actions: GlbInstance['actions'] = {};
    const bind = (slot: keyof GlbInstance['actions'], names: string[], once = false) => {
      const clip = findClip(tpl.clips, names);
      if (!clip) return;
      const act = mixer.clipAction(clip);
      if (once) {
        act.setLoop(THREE.LoopOnce, 1);
        act.clampWhenFinished = true;
      }
      actions[slot] = act;
    };

    bind('idle', ['Idle', 'Idle_Combat', 'Idle_B', 'Unarmed_Idle']);
    bind('walk', ['Walking_D_Skeletons', 'Walking_A', 'Walk', 'Walking_B']);
    bind('run', ['Running_A', 'Run', 'Running_B', 'Walking_A']);
    bind('attack', ['1H_Melee_Attack_Chop', '2H_Melee_Attack_Chop', '1H_Melee_Attack_Slice_Diagonal', 'Unarmed_Melee_Attack_Punch_A']);
    bind('ranged', ['2H_Ranged_Aiming', '1H_Ranged_Aiming', '2H_Ranged_Shoot', '1H_Ranged_Shoot']);
    bind('cast', ['Spellcast_Shoot', 'Spellcasting', 'Spellcast_Long']);
    bind('death', ['Death_A', 'Death_B', 'Death_C_Skeletons'], true);

    if (actions.idle) {
      actions.idle.play();
    }

    return {
      key,
      root,
      model,
      mixer,
      actions,
      current: actions.idle ? 'idle' : '',
      meshes,
      bones,
      materials,
      baseColors,
      baseEmissive,
      prevLostMask: 0,
      prevHp: -1,
      scale: scaleMul,
      lastUsed: 0,
    };
  }

  playState(inst: GlbInstance, slot: keyof GlbInstance['actions'], speed = 1) {
    const next = inst.actions[slot] ?? inst.actions.idle;
    if (!next) return;
    next.timeScale = speed;
    if (inst.current === slot) return;
    const prev = inst.actions[inst.current as keyof GlbInstance['actions']];
    if (prev && prev !== next) {
      prev.fadeOut(0.14);
    }
    next.reset().fadeIn(0.14).play();
    inst.current = slot;
  }

  /** Hide real GLB limb/head meshes (KayKit) or collapse skeleton bones (Soldier.glb) when dismembered! */
  applyLostParts(inst: GlbInstance, lost: LostParts) {
    const hasMeshParts =
      inst.meshes.head.length > 0 ||
      inst.meshes.armL.length > 0 ||
      inst.meshes.armR.length > 0 ||
      inst.meshes.legL.length > 0 ||
      inst.meshes.legR.length > 0;

    if (hasMeshParts) {
      for (const m of inst.meshes.head) m.visible = !lost.head;
      for (const m of inst.meshes.armL) m.visible = !lost.armL;
      for (const m of inst.meshes.armR) m.visible = !lost.armR;
      for (const m of inst.meshes.legL) m.visible = !lost.legL && !lost.bisected;
      for (const m of inst.meshes.legR) m.visible = !lost.legR && !lost.bisected;
    }

    // Also collapse skeleton bones on Mixamo Soldier.glb (where limbs share 1 SkinnedMesh)
    const setBoneScale = (bone: THREE.Object3D | undefined, cut: boolean) => {
      if (!bone) return;
      const v = cut ? 0.0001 : 1;
      bone.scale.set(v, v, v);
    };
    setBoneScale(inst.bones.head, lost.head);
    setBoneScale(inst.bones.armL, lost.armL);
    setBoneScale(inst.bones.armR, lost.armR);
    setBoneScale(inst.bones.legL, lost.legL || lost.bisected);
    setBoneScale(inst.bones.legR, lost.legR || lost.bisected);
  }

  setFlash(inst: GlbInstance, flash: number) {
    const f = Math.max(0, Math.min(1, flash));
    for (let i = 0; i < inst.materials.length; i++) {
      const m = inst.materials[i];
      if (f > 0.05) {
        m.emissive.setHex(0xffd0c4);
        m.emissiveIntensity = f * 0.95;
      } else {
        m.emissive.copy(inst.baseEmissive[i]);
        m.emissiveIntensity = m.emissive.r + m.emissive.g + m.emissive.b > 0.01 ? 0.7 : 0;
      }
    }
  }
}
