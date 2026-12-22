# 《再来一次》V2.2 声音素材

音乐由游戏引擎根据速度、追逐间距和场景实时编排。钢琴、弦乐、笑声和物件声使用以下 [CC0 素材](https://creativecommons.org/publicdomain/zero/1.0/)，片中没有使用参考视频的音轨或配音。采样经过切片、音量归一、淡入淡出和重采样，存放在 `src/audio/`。

| 游戏文件 | 录音及原作者 | 用途 |
| --- | --- | --- |
| piano、soft | [VSCO 2 Community Edition](https://versilian-studios.com/vsco-community/)，Versilian Studios，Upright Piano | 不同力度的立式钢琴、独奏尾声 |
| cello、bow、pluck | [VSCO 2 CE 原始采样](https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e/Strings)，Versilian Studios | 大提琴组、小提琴组与拨弦 |
| laugh_kid | [Child's laugh 1](https://freesound.org/people/medyk3D/sounds/616088/)，medyk3D | 少年赛与重返童年 |
| laugh_tease、laugh_warm | [manlaugh.wav](https://freesound.org/people/moxobna/sounds/44884/)，moxobna | 互相挑衅、大师赛与抢跑 |
| sob_quiet | [Crying Man](https://freesound.org/people/scottemoil/sounds/263776/)，scottemoil | 雪地里的哽咽 |
| snap_rope | [43 Romper cuerda](https://freesound.org/people/checholio/sounds/443833/)，checholio | 手套在拉扯中脱开 |
| crowd_gasp | [Crowd gasping in surprise](https://freesound.org/people/ShangusBurger/sounds/764201/)，Shane Vincent（ShangusBurger） | 雪橇继续下滑时，人群的吸气声 |
| creak_grip | [Rope Cracking](https://freesound.org/people/bahaish/sounds/145786/)，bahaish | 拉紧与摩擦 |

乐器文件名中的数字是原音的 MIDI 键号。游戏按谱面音高选择最近的采样并调整播放速度。源文件的许可也见 [VSCO 授权文本](VSCO-LICENSE.txt)。风、雪板、履带、牵引销弹出和落雪的两次响动、雪靴卡扣、低频冲击、心跳及混响由 Web Audio 合成。

这一版沿用上述录音。雪板边刃划过冰面、起跳到落地、冲进尾流和碎木溅雪的声响，随滑行路线触发。并肩腾空时，左右声道先后响起两声拨弦。

更新声音时可替换同名 MP3。采样为可选资源，构建时由 Vite 搜集。移除采样后，乐器使用合成音色，环境声与关键动作仍有反馈，缺少的真人笑声不会被合成语音替代。
