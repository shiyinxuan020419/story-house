// Two compositions per spread in book-local coordinates. The camera pans
// between them on the narrator's second phrase, then returns for exploration.
// [horizontal aim, height, depth, distance, azimuth]. The reading card uses
// the existing off-axis lens, not an extra crop of the finished image.
const plans = {
  stump: [
    [[-1.04,1.26,.45,4.88,-.16],[-.01,.92,.32,6.47,.08]],
    [[.92,.85,.54,5.25,-.14],[.45,.84,.08,6.13,.09]],
    [[.54,1.22,.57,4.57,-.10],[.72,1.26,.47,4.30,.06]],
    [[-.29,.95,.32,5.78,.09],[.68,1.03,.31,4.72,-.06]],
    [[.57,1.02,.36,5.26,-.15],[1.17,.90,.29,4.72,.07]],
    [[.92,.85,.56,5.49,.09],[-.38,1.17,.41,4.95,-.16]],
  ],
  boat: [
    [[.08,1.16,.10,5.11,-.15],[-.37,.86,.43,5.92,.05]],
    [[.45,1.09,.47,5.42,-.16],[.15,.78,.62,5.52,.06]],
    [[.10,1.25,.33,4.79,.14],[.28,1,.59,4.44,-.13]],
    [[-.76,.98,.14,6.11,.07],[.23,.95,.36,5.13,-.12]],
    [[.28,1,.48,5.14,-.08],[-.09,.74,.86,4.81,.09]],
    [[.48,.88,.25,5.65,-.02],[-.41,.79,.46,5.73,.12]],
  ],
  jar: [
    [[-.33,1.02,.28,5.16,-.11],[.24,1.10,.45,5.45,.09]],
    [[.59,1.13,.17,5.07,.09],[.95,1.25,.24,4.77,-.16]],
    [[.68,1.37,.05,5.06,.14],[-.13,1.19,.20,5.49,-.10]],
    [[-.61,1.10,.36,5.57,-.15],[-.18,.90,.68,4.58,.11]],
    [[.04,1.19,.27,5.19,-.09],[.29,1.03,.50,4.92,.08]],
    [[-.19,1.10,.46,4.85,.11],[.10,1.04,.40,4.31,-.11]],
  ],
  race: [
    [[-.67,1.04,.39,4.64,.12],[.37,.86,.55,4.87,-.10]],
    [[-.08,1,.08,6.38,-.04],[-.59,.86,.65,5.32,-.14]],
    [[.98,1.07,.03,5.07,-.13],[.89,.75,.08,4.40,.08]],
    [[-.03,.91,.36,5.62,.04],[.87,.86,.33,4.82,-.10]],
    [[-.33,.91,.38,6.55,.02],[.60,.90,.46,5.78,-.12]],
    [[-.38,.97,.45,5.14,.12],[.18,.95,.45,4.64,-.08]],
  ],
  crow: [
    [[-.29,1.35,-.05,5.93,-.07],[.09,1.35,.12,5.42,.07]],
    [[.90,1.02,.14,4.96,-.13],[.07,1.07,.25,5.27,.10]],
    [[.74,1.40,.10,4.74,-.14],[.76,1.35,.12,5.13,.10]],
    [[-.68,1.10,.38,5.12,.09],[.54,1.36,.22,5.71,-.09]],
    [[-.01,1.35,.21,5.94,-.08],[.38,1.38,.16,5.52,.06]],
    [[.73,1.43,.12,4.97,-.13],[.19,1.52,.08,5.98,.07]],
  ],
};
function smooth(t) {
  const x=Math.max(0,Math.min(1,t));
  return x*x*x*(x*(6*x-15)+10);
}

export function directSpread(view, open, origin, story, index, track) {
  const shot = plans[story]?.[index-1];
  if (!shot) return;
  const t=track.time();
  const {end,beat}=track;
  const enter=smooth((t-.12)/Math.min(2.45,end*.29));
  const exit=smooth((end-t)/Math.min(2.24,end*.255));
  const amount=enter*exit;
  const m=smooth((t-beat+1.24)/3.2);
  const mix=i=>shot[0][i]+(shot[1][i]-shot[0][i])*m;
  const yaw=mix(4), pitch=.39+.05*Math.cos(m*Math.PI);
  const r=mix(3);
  view.target.set(origin.x+mix(0),origin.y+mix(1),origin.z+mix(2));
  view.position.set(Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch))
    .multiplyScalar(r).add(view.target).lerp(open.position,1-amount);
  view.target.lerp(open.target,1-amount);
}
