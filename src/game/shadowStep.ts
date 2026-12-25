// shadowStep.ts
import * as THREE from "three";
import { clone as cloneWithSkeleton } from "three/examples/jsm/utils/SkeletonUtils.js";

/* -------------------------------------------------------------------------- */
/*                              Afterimage trail                              */
/* -------------------------------------------------------------------------- */

export interface AfterimageStyle {
  /** Silhouette color. */
  color?: THREE.ColorRepresentation;
  /** Initial opacity, from 0 to 1. */
  opacity?: number;
  /** Fade duration in seconds. */
  lifetime?: number;
}

export interface AfterimageTrailOptions extends AfterimageStyle {
  /** Number of silhouettes distributed along the dash. */
  count?: number;
}

interface ActiveAfterimage {
  root: THREE.Object3D;
  materials: THREE.MeshBasicMaterial[];
  skeletons: THREE.Skeleton[];
  age: number;
  lifetime: number;
  initialOpacity: number;
}

/**
 * Spawns dark, transparent clones and fades/removes them over time.
 *
 * Call update(dt) once per frame. Source geometry is shared and is never
 * disposed here; only resources created for the temporary ghosts are freed.
 */
export class AfterimageTrail {
  readonly root = new THREE.Group();

  private readonly ghosts: ActiveAfterimage[] = [];

  constructor(parent?: THREE.Object3D) {
    this.root.name = "ShadowStepAfterimages";
    parent?.add(this.root);
  }

  /** Spawn one silhouette at the source's current world transform. */
  spawn(
    source: THREE.Object3D,
    style: AfterimageStyle = {},
  ): THREE.Object3D {
    source.updateWorldMatrix(true, false);
    return this.spawnFromMatrix(source, source.matrixWorld, style);
  }

  /**
   * Spawn silhouettes between two world-space positions.
   *
   * The source's current world transform is used as the starting transform,
   * so call this before moving the visible player model to `to`.
   */
  spawnTrail(
    source: THREE.Object3D,
    from: THREE.Vector3,
    to: THREE.Vector3,
    options: AfterimageTrailOptions = {},
  ): THREE.Object3D[] {
    const count = Math.max(0, Math.floor(options.count ?? 5));
    if (count === 0) return [];

    source.updateWorldMatrix(true, false);

    const roots: THREE.Object3D[] = [];
    const basePosition = new THREE.Vector3().setFromMatrixPosition(
      source.matrixWorld,
    );
    const travel = new THREE.Vector3().subVectors(to, from);

    for (let i = 0; i < count; i++) {
      const t = count === 1 ? 0 : i / (count - 1);
      const matrix = source.matrixWorld.clone();

      matrix.setPosition(
        basePosition.clone().addScaledVector(travel, t),
      );

      roots.push(this.spawnFromMatrix(source, matrix, options));
    }

    return roots;
  }

  update(dtSeconds: number): void {
    const dt = Number.isFinite(dtSeconds)
      ? Math.max(0, dtSeconds)
      : 0;

    for (let i = this.ghosts.length - 1; i >= 0; i--) {
      const ghost = this.ghosts[i];
      ghost.age += dt;

      const t = Math.min(ghost.age / ghost.lifetime, 1);
      const opacity = ghost.initialOpacity * (1 - t);

      for (const material of ghost.materials) {
        material.opacity = opacity;
      }

      if (t >= 1) this.removeAt(i);
    }
  }

  clear(): void {
    for (let i = this.ghosts.length - 1; i >= 0; i--) {
      this.removeAt(i);
    }
  }

  dispose(): void {
    this.clear();
    this.root.removeFromParent();
  }

  get activeCount(): number {
    return this.ghosts.length;
  }

  private spawnFromMatrix(
    source: THREE.Object3D,
    worldMatrix: THREE.Matrix4,
    style: AfterimageStyle,
  ): THREE.Object3D {
    // SkeletonUtils preserves skinned-mesh/bone associations. Pass a model
    // root containing both the meshes and their bones.
    const ghostRoot = cloneWithSkeleton(source);
    ghostRoot.name = "ShadowStepAfterimage";

    const position = new THREE.Vector3();
    const rotation = new THREE.Quaternion();
    const scale = new THREE.Vector3();
    worldMatrix.decompose(position, rotation, scale);

    ghostRoot.position.copy(position);
    ghostRoot.quaternion.copy(rotation);
    ghostRoot.scale.copy(scale);
    ghostRoot.matrixAutoUpdate = true;
    ghostRoot.updateMatrix();

    const color = style.color ?? 0x100b18;
    const initialOpacity = THREE.MathUtils.clamp(
      style.opacity ?? 0.45,
      0,
      1,
    );
    const lifetime = Math.max(0.01, style.lifetime ?? 0.35);

    const materials: THREE.MeshBasicMaterial[] = [];
    const skeletons: THREE.Skeleton[] = [];

    ghostRoot.traverse((object) => {
      const mesh = object as THREE.Mesh;
      if (!mesh.isMesh) return;

      const sourceMaterials = Array.isArray(mesh.material)
        ? mesh.material
        : [mesh.material];

      const replacements = sourceMaterials.map((sourceMaterial) => {
        const material = new THREE.MeshBasicMaterial({
          color,
          transparent: true,
          opacity: initialOpacity,
          depthWrite: false,
          side: sourceMaterial.side,
          toneMapped: false,
          fog: false,
        });

        materials.push(material);
        return material;
      });

      mesh.material = Array.isArray(mesh.material)
        ? replacements
        : replacements[0]!;

      mesh.castShadow = false;
      mesh.receiveShadow = false;
      mesh.renderOrder = 10;

      const skinnedMesh = mesh as THREE.SkinnedMesh;
      if (
        skinnedMesh.isSkinnedMesh &&
        !skeletons.includes(skinnedMesh.skeleton)
      ) {
        skeletons.push(skinnedMesh.skeleton);
      }
    });

    this.root.add(ghostRoot);
    this.ghosts.push({
      root: ghostRoot,
      materials,
      skeletons,
      age: 0,
      lifetime,
      initialOpacity,
    });

    return ghostRoot;
  }

  private removeAt(index: number): void {
    const [ghost] = this.ghosts.splice(index, 1);

    ghost.root.removeFromParent();

    for (const material of ghost.materials) {
      material.dispose();
    }

    for (const skeleton of ghost.skeletons) {
      skeleton.dispose();
    }
  }
}

/* -------------------------------------------------------------------------- */
/*                                 Shadow step                                */
/* -------------------------------------------------------------------------- */

export interface PhantomStrikeTarget {
  readonly id: string | number;
  /** World-space center of the enemy's hurtbox. */
  readonly position: THREE.Vector3;
  /** Hurtbox radius used for the swept dash test. */
  readonly radius?: number;
  readonly alive?: boolean;
  readonly enabled?: boolean;
}

export interface PhantomStrikeHit<
  T extends PhantomStrikeTarget = PhantomStrikeTarget,
> {
  target: T;
  damage: number;
  point: THREE.Vector3;
}

export interface ShadowStepResult<
  T extends PhantomStrikeTarget = PhantomStrikeTarget,
> {
  start: THREE.Vector3;
  end: THREE.Vector3;
  direction: THREE.Vector3;
  phantomStrikes: PhantomStrikeHit<T>[];
}

export interface ShadowStepOptions {
  /** Blink distance in world units. */
  distance?: number;
  /** Invincibility duration in seconds. */
  invulnerabilityDuration?: number;
  maxCharges?: number;
  /** Seconds required to restore one charge. */
  rechargeSeconds?: number;
  phantomStrikeDamage?: number;
  /** Used when a target does not provide a radius. */
  defaultTargetRadius?: number;
  afterimageCount?: number;
  afterimageLifetime?: number;
  afterimageOpacity?: number;
  afterimageColor?: THREE.ColorRepresentation;
}

export class ShadowStep {
  readonly maxCharges: number;
  readonly rechargeSeconds: number;
  readonly phantomStrikeDamage: number;

  private readonly distance: number;
  private readonly invulnerabilityDuration: number;
  private readonly defaultTargetRadius: number;
  private readonly afterimageCount: number;
  private readonly afterimageLifetime: number;
  private readonly afterimageOpacity: number;
  private readonly afterimageColor: THREE.ColorRepresentation;

  private currentCharges: number;
  private rechargeRemaining = 0;
  private invulnerableRemaining = 0;

  constructor(
    private readonly playerVisual: THREE.Object3D,
    private readonly afterimages: AfterimageTrail,
    options: ShadowStepOptions = {},
  ) {
    this.distance = Math.max(0, options.distance ?? 5);
    this.invulnerabilityDuration = Math.max(
      0,
      options.invulnerabilityDuration ?? 0.2,
    );

    this.maxCharges = Math.max(
      1,
      Math.floor(options.maxCharges ?? 2),
    );
    this.rechargeSeconds = Math.max(
      0.001,
      options.rechargeSeconds ?? 2.5,
    );

    this.phantomStrikeDamage = Math.max(
      0,
      options.phantomStrikeDamage ?? 35,
    );
    this.defaultTargetRadius = Math.max(
      0,
      options.defaultTargetRadius ?? 0.7,
    );

    this.afterimageCount = Math.max(
      0,
      Math.floor(options.afterimageCount ?? 5),
    );
    this.afterimageLifetime = Math.max(
      0.01,
      options.afterimageLifetime ?? 0.35,
    );
    this.afterimageOpacity = THREE.MathUtils.clamp(
      options.afterimageOpacity ?? 0.45,
      0,
      1,
    );
    this.afterimageColor = options.afterimageColor ?? 0x100b18;

    this.currentCharges = this.maxCharges;
  }

  get charges(): number {
    return this.currentCharges;
  }

  get canDash(): boolean {
    return this.currentCharges > 0;
  }

  /** Check this before applying damage to the player. */
  get isInvulnerable(): boolean {
    return this.invulnerableRemaining > 0;
  }

  get invulnerabilityRemaining(): number {
    return this.invulnerableRemaining;
  }

  get nextChargeInSeconds(): number {
    return this.currentCharges >= this.maxCharges
      ? 0
      : this.rechargeRemaining;
  }

  /** Recharge progress toward the next charge, from 0 to 1. */
  get rechargeProgress(): number {
    if (this.currentCharges >= this.maxCharges) return 1;

    return THREE.MathUtils.clamp(
      1 - this.rechargeRemaining / this.rechargeSeconds,
      0,
      1,
    );
  }

  /**
   * Advances i-frames, charge recharge, and afterimage fading.
   * `dtSeconds` must use the same time scale as the rest of the game.
   */
  update(dtSeconds: number): void {
    const dt = Number.isFinite(dtSeconds)
      ? Math.max(0, dtSeconds)
      : 0;

    this.invulnerableRemaining = Math.max(
      0,
      this.invulnerableRemaining - dt,
    );

    if (this.currentCharges < this.maxCharges && dt > 0) {
      this.rechargeRemaining -= dt;

      // A while loop also handles large dt values and multiple recharges.
      while (
        this.currentCharges < this.maxCharges &&
        this.rechargeRemaining <= 0
      ) {
        this.currentCharges++;

        if (this.currentCharges >= this.maxCharges) {
          this.currentCharges = this.maxCharges;
          this.rechargeRemaining = 0;
          break;
        }

        this.rechargeRemaining += this.rechargeSeconds;
      }
    }

    this.afterimages.update(dt);
  }

  /**
   * Attempts an instantaneous dash.
   *
   * Returns null without consuming a charge if no charge is available or the
   * direction is zero. On success, copy/sweep the player to `result.end`.
   */
  tryDash<T extends PhantomStrikeTarget>(
    origin: THREE.Vector3,
    direction: THREE.Vector3,
    targets: Iterable<T> = [],
    onPhantomStrike?: (hit: PhantomStrikeHit<T>) => void,
  ): ShadowStepResult<T> | null {
    if (this.currentCharges <= 0) return null;

    const dashDirection = direction.clone();
    if (dashDirection.lengthSq() < 1e-12) return null;
    dashDirection.normalize();

    const start = origin.clone();
    const end = start.clone().addScaledVector(
      dashDirection,
      this.distance,
    );

    const wasFull = this.currentCharges === this.maxCharges;
    this.currentCharges--;

    // Starting from full begins a recharge cycle. Using another charge does
    // not reset an already-running recharge timer.
    if (wasFull) {
      this.rechargeRemaining = this.rechargeSeconds;
    }

    this.invulnerableRemaining = this.invulnerabilityDuration;

    // Spawn while the visible model still has its starting world transform.
    this.afterimages.spawnTrail(this.playerVisual, start, end, {
      count: this.afterimageCount,
      lifetime: this.afterimageLifetime,
      opacity: this.afterimageOpacity,
      color: this.afterimageColor,
    });

    const phantomStrikes = this.findPhantomStrikes(
      start,
      end,
      targets,
    );

    for (const hit of phantomStrikes) {
      onPhantomStrike?.(hit);
    }

    return {
      start,
      end,
      direction: dashDirection,
      phantomStrikes,
    };
  }

  reset(): void {
    this.currentCharges = this.maxCharges;
    this.rechargeRemaining = 0;
    this.invulnerableRemaining = 0;
  }

  private findPhantomStrikes<T extends PhantomStrikeTarget>(
    start: THREE.Vector3,
    end: THREE.Vector3,
    targets: Iterable<T>,
  ): PhantomStrikeHit<T>[] {
    const hits: PhantomStrikeHit<T>[] = [];
    const seen = new Set<string | number>();

    const segment = new THREE.Vector3().subVectors(end, start);
    const segmentLengthSq = segment.lengthSq();
    const toTarget = new THREE.Vector3();
    const closestPoint = new THREE.Vector3();

    for (const target of targets) {
      if (
        target.alive === false ||
        target.enabled === false ||
        seen.has(target.id)
      ) {
        continue;
      }

      seen.add(target.id);

      const radius = Math.max(
        0,
        target.radius ?? this.defaultTargetRadius,
      );

      // Closest point on the dash segment to the enemy hurtbox center.
      const t = segmentLengthSq > 0
        ? THREE.MathUtils.clamp(
            toTarget
              .subVectors(target.position, start)
              .dot(segment) / segmentLengthSq,
            0,
            1,
          )
        : 0;

      closestPoint.copy(start).addScaledVector(segment, t);

      if (
        closestPoint.distanceToSquared(target.position) <=
        radius * radius
      ) {
        hits.push({
          target,
          damage: this.phantomStrikeDamage,
          point: closestPoint.clone(),
        });
      }
    }

    return hits;
  }
}
