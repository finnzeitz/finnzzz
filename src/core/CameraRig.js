import * as THREE from 'three';

/**
 * Kamera seitlich-schräg hinter dem Spieler, schaut auf die Mitte zwischen
 * beiden Boxern. Unterstützt Kamerawackeln (shake).
 */
export class CameraRig {
  constructor() {
    this.camera = new THREE.PerspectiveCamera(55, 1, 0.1, 80);
    this.pos = new THREE.Vector3(0, 3, -5);
    this.look = new THREE.Vector3(0, 1.2, 0);
    this.shakeAmount = 0;
    this.portrait = false;
    this._tmpPos = new THREE.Vector3();
    this._tmpLook = new THREE.Vector3();
  }

  setAspect(aspect) {
    this.portrait = aspect < 1;
    this.camera.aspect = aspect;
    this.camera.fov = this.portrait ? 62 : 52;
    this.camera.updateProjectionMatrix();
  }

  shake(amount) {
    this.shakeAmount = Math.max(this.shakeAmount, amount);
  }

  /** Kamera sofort hinter den Spieler setzen (z.B. Rundenstart) */
  snap(player, opponent) {
    this.update(player, opponent, 1, true);
  }

  update(player, opponent, dt, instant = false) {
    const p = player.pos;
    const o = opponent.pos;
    const dx = o.x - p.x;
    const dz = o.z - p.z;
    const len = Math.hypot(dx, dz) || 1;
    const fx = dx / len, fz = dz / len;   // Richtung zum Gegner
    const rx = -fz, rz = fx;              // "rechts" aus Sicht des Spielers

    const back = this.portrait ? 4.2 : 3.2;
    const side = this.portrait ? 1.8 : 2.1;
    const up = this.portrait ? 2.9 : 2.4;

    this._tmpPos.set(p.x - fx * back - rx * side, up, p.z - fz * back - rz * side);
    // Blickpunkt etwas Richtung Gegner, damit der eigene Boxer ihn nicht verdeckt
    this._tmpLook.set(p.x + dx * 0.7, 1.15, p.z + dz * 0.7);

    // Kamera bleibt in der Halle (schwebt über den Köpfen des Publikums)
    const lim = 8;
    this._tmpPos.x = Math.max(-lim, Math.min(lim, this._tmpPos.x));
    this._tmpPos.z = Math.max(-lim, Math.min(lim, this._tmpPos.z));

    const k = instant ? 1 : 1 - Math.exp(-dt * 6);
    this.pos.lerp(this._tmpPos, k);
    this.look.lerp(this._tmpLook, k);

    this.camera.position.copy(this.pos);
    if (this.shakeAmount > 0.001) {
      const s = this.shakeAmount;
      this.camera.position.x += (Math.random() - 0.5) * s;
      this.camera.position.y += (Math.random() - 0.5) * s;
      this.camera.position.z += (Math.random() - 0.5) * s;
      this.shakeAmount *= Math.exp(-dt * 14);
    }
    this.camera.lookAt(this.look);
  }
}
