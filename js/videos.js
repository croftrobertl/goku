// Follow-along videos on YouTube. Add a new one only once it is public, so nobody gets a dead button.
import { toast } from './ui.js';
// The videos are private while they are being reviewed (Dec 26, 2026), so the app hides every link to them. Set this to true once they are public again.
export const VIDEOS_PUBLIC = false;
// By move: [label, video id]. Public since Dec 17, 2026 (the push-up bars since Dec 26).
export const VIDEOS = {
  'box-squat': [['Beginner', 'pdMKWSCl_uE'], ['Harder', '9InvNr5awRI']],
  'knee-pushup': [['Beginner', 'ggf4uX6v61k'], ['Harder', 'gb_iWpGV4JI']],
  'incline-pushup': [['Hands on a chair', 'gb_iWpGV4JI']],
  'db-floor-fly': [['Beginner', 'PGZ3gGEPxF0'], ['Harder', 'Q6QZ9wNWCWE']],
  'glute-bridge': [['Beginner', 'ERPZeqootRE'], ['Harder', 'Ns5zU7zm2a0']],
  'db-squeeze-press': [['Beginner', 'BBliyo4K2nw'], ['Harder', 'oUsbIm_duJE']],
  'aw-side-leg-lift': [['Beginner', 'WxyjUUYHIn0'], ['Harder', 'lSQY34up3Ws']],
  'dead-bug': [['Beginner', 'HoFs6V4zTjI'], ['Harder', 'FILPYz4sSxk']],
  'kb-deadlift': [['Beginner', 'HHnekeQdXhE'], ['Harder', 'Peq4C5aXgtw']],
  'db-floor-press': [['Beginner', 'XPyLPfA3E6w'], ['Harder', 'BpXdEB4uN4Y']],
  'db-shoulder-press': [['Beginner', 'UO3o6Deq80k'], ['Harder', '2y45MA2iSEk']],
  'db-row': [['Beginner', 'd7DofaqgfHY'], ['Harder', '9CEtuo1TT-M']],
  'slider-reverse-lunge': [['Beginner', 'qT2eCULWyd8'], ['Harder', 'VPycdHsl6Mw']],
  'db-floor-pullover': [['Beginner', 'DPvhcGxE9N8'], ['Harder', 'ItJWKw02sOQ']],
  'bird-dog': [['Beginner', 'fIN6OIYXiUw'], ['Harder', 'tV0SzoHShV0']],
  'tripod-tuck': [['First step', 'nMzZCSVhtTg'], ['Practice with a warm-up', 'y96qZHdhzf4']],
  'tripod-headstand': [['At the wall', 'fgWK7VrnPek'], ['Away from the wall', 'VeQK0Jfpaf8'], ['Practice with a warm-up', 'y96qZHdhzf4']],
  'headstand-straddle': [['Straddle', 'hZcjVMBJMEU'], ['Scissor legs', 'Jh19Tc6s7LY'], ['Diamond legs', 'inW8vpPWyUE']],
  'crow': [['Step by step', 'vcWt8VbVk44']],
  'dolphin': [['Step by step', 'BsYJAWss5og']],
  'forearm-stand': [['At the wall', '2FRufW_1WJQ']],
  'crown-spot': [['Drill', 'rpVAyshHl1E']],
  'child-pose': [['Follow along', 'NkasmYSVz-Y']],
  'legs-up-wall': [['Follow along', 'fY-klswvQF4']],
  'wall-l-shape': [['Step by step', 'Lnpy3gkhJOc']],
  'front-splits': [['With blocks', 'Rbc_JQ2Jrek'], ['Splits and folds practice', 'd4SmOUyBD20']],
  'middle-splits': [['Beginner', 'wy-GBz7za-A'], ['Splits and folds practice', 'd4SmOUyBD20']],
  'pike-fold': [['Beginner', 'O8_lx3AF45M'], ['Splits and folds practice', 'd4SmOUyBD20']],
  'bar-support': [['Beginner', 'RSJTIBorGVk']],
  'bar-pushup': [['Beginner', 'mo7Jw0GDby0']],
  'bar-climber': [['Beginner', 'DrDD_U4w_MQ']],
  'bar-dip': [['Beginner', '-QFwesYkoj0']],
  'bar-tuck': [['Beginner', 'XpGI7pFN_0s']],
  'bar-l-sit': [['Step by step', '3gNXDFNtLe8']],
};
export const videosFor = id => VIDEOS_PUBLIC && VIDEOS[id] || [];
export const setVideo = id => VIDEOS_PUBLIC ? SET_VIDEOS[id] : undefined;
// By ready-made set: [video id, minutes]. Public since Dec 25, 2026.
export const SET_VIDEOS = {
  'rt-steady': ['gNlb_9ZeViI', 16],
  'rt-easy-evening': ['u8uP_cck0ac', 13],
  'rt-morning': ['CYPdW4d6Waw', 14],
  'rt-desk-break': ['ectQmvvio8g', 10],
  'rt-before-run': ['OH1ZwU0Ccmc', 14],
  'rt-after-run': ['hfkfcE2xrvU', 12],
  'rt-after-lifting': ['YJYEke_aInA', 12],
  'rt-before-bed': ['Ue68EfWS6bs', 13],
  'rt-hips': ['lz8QTrh0mW8', 13],
  'rt-back': ['Kc8KsslVWEQ', 13],
  'rt-splits-practice': ['VS98yZsAbUw', 21],
  'rt-whole-body': ['qTI6Ii5Hsco', 18],
  'sun-salutation-a': ['FCfl5LGHa30', 7],
  'sun-salutation-b': ['TpxwouDYigs', 8],
  'yoga-first-class': ['Wx9C4QZEKwc', 14],
  'yoga-gentle-morning': ['BjjqmDJcWW8', 13],
  'yoga-bedtime': ['YhRYGMbh43A', 17],
  'yoga-chair': ['gc9wrfRIqx8', 14],
  'yoga-balance': ['3UN9YAtWyqE', 17],
  'yoga-hips': ['fb7l-gounIg', 17],
  'yoga-backbends': ['4RSDYTOqWrg', 19],
  'yoga-strength': ['VJCcjHymNG0', 18],
  'pil-r-first-class': ['S5rUAclvDC4', 17],
  'pil-r-classical-beginner': ['GlfDGqaIe0c', 12],
  'pil-r-ten-minute-core': ['JS2kmFCuiMA', 15],
  'pil-r-back-friendly': ['xgyu6-lBiss', 15],
  'pil-r-legs-hips': ['U9DwGsdapoI', 17],
  'pil-r-classical-intermediate': ['awLaKdRXUKM', 32],
  'pil-r-head-down': ['aSgApj6W6xo', 13],
  'pil-r-standing-wall': ['mn01BDsydW8', 12],
};
export function openVideo(id) {
  if (navigator.onLine === false) return toast('The video needs the internet. Try again when you are online.');
  window.open('https://www.youtube.com/watch?v=' + id, '_blank', 'noopener');
}
