// Follow-along videos on YouTube, by move: [label, video id]. The move page shows "Watch the video" only once a
// video's first public day is here, so a private video never gets a dead button.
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
};
// Video id → its first public day ('YYYY-MM-DD'). Empty until the YouTube schedule is set.
export const PUBLIC = {};
export const videosFor = (id, day) => (VIDEOS[id] || []).filter(([, v]) => PUBLIC[v] && PUBLIC[v] <= day);
