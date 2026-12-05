/**
 * Vermessung der Charaktere im Artwork (art/charakter-sheet.png, 1536×1024).
 *
 * Alle Angaben in Sheet-Pixeln:
 *   x  = waagrecht in der VORDERansicht
 *   y  = senkrecht in der Vorderansicht
 *   z  = waagrecht in der SEITENansicht (Figur schaut nach rechts = +z)
 *
 * view: Mittelachsen/Fußlinie der drei Ansichten + Maßstab (Pixel pro Meter).
 * Teile (parts) sind "Lofts": Keyframes [y, xLinks, xRechts, zHinten, zVorne] beschreiben
 * die Silhouette von vorne und von der Seite; dazwischen wird ein abgerundeter Querschnitt
 * erzeugt.  Die Textur wird aus der jeweils passenden Ansicht aufprojiziert.
 * Arme/Beine sind für die rechte Körperseite (im Bild links) angegeben und werden gespiegelt.
 */
export const ART_SPECS = {
  koenig: {
    id: 'koenig',
    height: 1.88,
    view: { cx: 530, cz: 1036, cxBack: 865, feetFront: 451, feetSide: 450, feetBack: 450, scale: 170 },
    joints: {
      hips: [530, 322, 1046],
      waist: [530, 300, 1046],
      neck: [530, 210, 1032],
      shoulder: [460, 230, 1020],
      elbow: [459, 281, 1020],
      hip: [498, 330, 1037],
      knee: [498, 393, 1037],
      ankle: [498, 438, 1037],
    },
    mirror: { arm: 530, leg: 532.5 },
    parts: [
      // Krone: Zacken-Ring aus wenigen Faces
      { name: 'crown', group: 'head', joint: 'head', sideBias: 2.2,
        crown: { x: [492, 568], z: [999, 1071], bottom: 163, top: 143, spike: 129, dome: 134 } },
      { name: 'head', joint: 'head', face: true, sideBias: 2.2, kf: [
        [158, 491, 569, 998, 1068], [196, 485, 576, 994, 1072], [208, 489, 572, 997, 1066], [216, 503, 557, 1006, 1054]] },
      // breiter, trapezförmiger Rumpf mit kantigem Bauch
      { name: 'chest', joint: 'chest', side: 'patched', kf: [
        [204, 496, 564, 1004, 1058], [212, 458, 602, 988, 1070], [228, 460, 600, 984, 1086],
        [290, 464, 596, 986, 1110], [320, 472, 588, 994, 1102]] },
      { name: 'skirt', group: 'chest', joint: 'body', side: 'patched', kf: [
        [300, 470, 590, 992, 1104], [358, 460, 600, 988, 1110], [363, 470, 590, 996, 1100]] },
      { name: 'upperArm', group: 'arm', joint: 'arm', limb: 'arm', kf: [
        [214, 450, 480, 1000, 1042], [228, 446, 478, 997, 1044], [283, 446, 474, 999, 1041]] },
      { name: 'foreArm', group: 'arm', joint: 'elbow', limb: 'arm', kf: [
        [278, 447, 472, 1001, 1040], [292, 446, 473, 1001, 1041]] },
      { name: 'hand', joint: 'elbow', limb: 'arm', kf: [
        [289, 440, 476, 998, 1047], [326, 440, 475, 1002, 1046], [338, 448, 468, 1012, 1036]] },
      // kurze, kräftige Beine
      { name: 'thigh', group: 'leg', joint: 'leg', limb: 'leg', side: 'patched', backAs: 'front', kf: [
        [326, 483, 513, 1019, 1056], [395, 482, 514, 1019, 1055]] },
      { name: 'shin', group: 'leg', joint: 'knee', limb: 'leg', side: 'patched', backAs: 'front', kf: [
        [388, 480, 516, 1019, 1056], [400, 476, 519, 1018, 1058], [438, 475, 519, 1019, 1060]] },
      { name: 'boot', joint: 'ankle', limb: 'leg', side: 'patched', kf: [
        [434, 473, 520, 1018, 1062], [442, 471, 521, 1018, 1080], [451, 470, 522, 1018, 1086]] },
    ],
    // Proportionen je Körpergruppe: [Breite, Tiefe] als Faktor (1 = wie im Artwork)
    proportions: { head: [1, 1], chest: [1.06, 1], arm: [1.05, 1.05], hand: [1.1, 1.05], leg: [1.2, 1.12], boot: [1.15, 1.05] },
    sidePatch: { src: [950, 120, 170, 340], dst: [0, 1030], clones: [{ from: [1048, 214, 53, 128], to: [995, 214] }] },
    face: {
      rect: [478, 124, 582, 216],
      eyes: [[521, 174], [540, 174]], eyeW: 8, browDy: -6,
      mouth: [530, 190], mouthW: 22, mouthDy: 0, mustache: false,
      skinAt: [515, 196], skinDarkAt: [530, 203],
    },
    portraits: {
      normal: [1164, 69, 158, 158], grin: [1164, 69, 158, 158],
      angry: [1351, 240, 160, 155], hurt: [1349, 407, 162, 150], surprised: [1351, 70, 152, 157],
    },
    // Umhang (Stoffsimulation): Ringe um den Körper, die oberen zwei sind am Kragen fest
    cape: {
      cols: 5, rows: 6, pinnedRows: 2,   // wenige Punkte = flache, kantige Platten
      rings: [
        { y: 1.47, rx: 0.27, rz: 0.2 },   // Hermelinkragen hinter dem Kopf
        { y: 1.33, rx: 0.43, rz: 0.3 },   // auf den Schultern
        { y: 0.13, rx: 0.53, rz: 0.43 },  // Saum
      ],
      zc: -0.01,
      arc: [0.12, 0.88],                   // Umfang (Anteil von PI) hinter dem Körper
      uv: { x0: 798, x1: 940, rowsPx: [200, 240, 427] },
      colliders: [
        { joint: 'chest', c: [0, 1.15, 0.05], r: 0.35 },
        { joint: 'chest', c: [0, 1.3, -0.04], r: 0.27 },
        { joint: 'chest', c: [0.3, 1.27, -0.08], r: 0.17 },
        { joint: 'chest', c: [-0.3, 1.27, -0.08], r: 0.17 },
        { joint: 'body', c: [0, 0.78, 0.06], r: 0.37 },
        { joint: 'body', c: [0, 0.6, 0.05], r: 0.35 },
        { joint: 'kneeL', c: [0, 0, 0], r: 0.13 },
        { joint: 'kneeR', c: [0, 0, 0], r: 0.13 },
        { joint: 'legL', c: [0, -0.18, 0], r: 0.15 },
        { joint: 'legR', c: [0, -0.18, 0], r: 0.15 },
      ],
    },
  },

  sepp: {
    id: 'sepp',
    height: 1.93,
    view: { cx: 530, cz: 998, cxBack: 858, feetFront: 930, feetSide: 930, feetBack: 932, scale: 170 },
    joints: {
      hips: [530, 785, 998],
      waist: [530, 762, 998],
      neck: [528, 683, 995],
      shoulder: [486, 696, 990],
      elbow: [485, 737, 990],
      hip: [514, 790, 997],
      knee: [514, 857, 997],
      ankle: [514, 915, 997],
    },
    mirror: { arm: 530, leg: 531 },
    parts: [
      // eckiger Kopf mit kantigem Kinn
      { name: 'head', joint: 'head', face: true, sideBias: 2.2, kf: [
        [600, 504, 548, 978, 1014], [610, 494, 555, 967, 1028], [660, 496, 556, 968, 1035],
        [672, 504, 553, 976, 1030], [686, 514, 544, 986, 1016]] },
      // schmaler, gerader Rumpf (Hemd)
      { name: 'chest', joint: 'chest', side: 'patched', kf: [
        [680, 514, 546, 984, 1010], [690, 492, 566, 976, 1018], [700, 497, 562, 972, 1020], [772, 498, 561, 972, 1022]] },
      // Weste als eigene flache Box über dem Hemd
      { name: 'vest', group: 'chest', joint: 'chest', side: 'patched', bevel: 0.12, kf: [
        [694, 495, 564, 969, 1025], [757, 495, 564, 968, 1027]] },
      { name: 'pelvis', group: 'chest', joint: 'body', side: 'patched', kf: [
        [760, 497, 563, 974, 1023], [800, 499, 561, 979, 1018]] },
      { name: 'upperArm', group: 'arm', joint: 'arm', limb: 'arm', kf: [
        [690, 478, 502, 978, 1006], [700, 472, 499, 976, 1004], [740, 470, 497, 975, 1003]] },
      { name: 'foreArm', group: 'arm', joint: 'elbow', limb: 'arm', kf: [
        [735, 470, 497, 975, 1003], [775, 473, 500, 979, 1005]] },
      { name: 'hand', joint: 'elbow', limb: 'arm', kf: [
        [773, 474, 502, 981, 1008], [800, 474, 502, 982, 1008], [811, 477, 499, 984, 1005]] },
      { name: 'thigh', group: 'leg', joint: 'leg', limb: 'leg', side: 'patched', kf: [
        [785, 498, 532, 982, 1020], [860, 496, 530, 980, 1014]] },
      { name: 'shin', group: 'leg', joint: 'knee', limb: 'leg', side: 'patched', kf: [
        [852, 495, 530, 979, 1014], [915, 483, 528, 974, 1012]] },
      { name: 'boot', joint: 'ankle', limb: 'leg', side: 'patched', kf: [
        [912, 479, 522, 973, 1014], [921, 478, 518, 973, 1030], [931, 477, 516, 973, 1036]] },
    ],
    proportions: { head: [1, 1], chest: [0.96, 1], arm: [1, 1], hand: [1.05, 1.05], leg: [1, 1], boot: [1.05, 1] },
    sidePatch: { src: [940, 590, 120, 350], dst: [200, 1030], clones: [{ from: [835, 690, 31, 122], to: [973, 690] }] },
    face: {
      rect: [488, 596, 560, 690],
      eyes: [[524, 641], [547, 641]], eyeW: 10, browDy: -13,
      mouth: [539, 671], mouthW: 12, mouthDy: 0, mustache: true,
      skinAt: [512, 648], skinDarkAt: [530, 676],
    },
    // Ginger-Mo: Haare und Schnurrbart im Porträt rotblond färben
    recolor: { hue: [8, 48], light: [0.03, 0.42], sat: [0.12, 1], toHue: 19, satMul: 1.9, lightMul: 1.75 },
    portraits: {
      normal: [1169, 594, 109, 148], grin: [1356, 595, 115, 154],
      angry: [1356, 595, 115, 154], surprised: [1169, 765, 109, 166], hurt: [1344, 765, 130, 166],
    },
  },
};
