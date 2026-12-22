# 《再来一次》V2.3 声音素材

音乐由游戏引擎根据速度、追逐间距和场景实时编排。钢琴、弦乐、笑声和物件声使用以下 [CC0 素材](https://creativecommons.org/publicdomain/zero/1.0/)，片中没有使用参考视频的音轨或配音。采样经过切片、音量归一、淡入淡出和重采样，存放在 `src/audio/`。

| 游戏文件 | 录音及原作者 | 用途 |
| --- | --- | --- |
| piano、soft | [VSCO 2 Community Edition](https://versilian-studios.com/vsco-community/)，Versilian Studios，Upright Piano | 不同力度的立式钢琴、独奏尾声 |
| cello、bow、pluck | [VSCO 2 CE 原始采样](https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e/Strings)，Versilian Studios | 大提琴组、小提琴组与拨弦 |
| bass、spic、trem | [VSCO 2 CE 弦乐](https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e/Strings) | 低音提琴长弓与大提琴组的短弓、颤弓 |
| horn | [VSCO 2 CE 圆号](https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e/Brass/F%20Horn) | 重逢后呼应弦乐的中声部 |
| timpani | [VSCO 2 CE 定音鼓](https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e/Percussion/Timpani) | 脱钩、抓握、分岔和重逢冲刺 |
| breath | [vocals panting.WAV](https://freesound.org/people/myfreesoundaccount1998/sounds/543243/)，myfreesoundaccount1998 | 男声喘息录音，截取 1.48 至 4.84 秒，滤去低频风噪，抓握时交替播放三次不同的呼吸 |
| laugh_kid | [Child's laugh 1](https://freesound.org/people/medyk3D/sounds/616088/)，medyk3D | 少年赛与重返童年 |
| laugh_tease、laugh_warm | [manlaugh.wav](https://freesound.org/people/moxobna/sounds/44884/)，moxobna | 互相挑衅、大师赛与抢跑 |
| sob_quiet | [Crying Man](https://freesound.org/people/scottemoil/sounds/263776/)，scottemoil | 雪地里的哽咽 |
| snap_rope | [43 Romper cuerda](https://freesound.org/people/checholio/sounds/443833/)，checholio | 手套在拉扯中脱开 |
| crowd_gasp | [Crowd gasping in surprise](https://freesound.org/people/ShangusBurger/sounds/764201/)，Shane Vincent（ShangusBurger） | 雪橇继续下滑时，人群的吸气声 |
| creak_grip | [Rope Cracking](https://freesound.org/people/bahaish/sounds/145786/)，bahaish | 拉紧与摩擦 |

乐器文件名中的数字是原音的 MIDI 键号。游戏按谱面音高选择最近的采样并调整播放速度。源文件的许可也见 [VSCO 授权文本](VSCO-LICENSE.txt)。风、雪板、履带、牵引销弹出和落雪的两次响动、雪靴卡扣、低频冲击、心跳及混响由 Web Audio 合成。

少年赛以钢琴和拨弦起步，成年赛加短弓，大师赛叠入低音提琴。葬礼把原来的 D 大调动机落到 D 小调。插销脱开时，低音与颤弓先动。阿川抬眼后节奏加快，追逐靠实际滑行时间和拉扯力度继续推进。入雾时配乐退去半秒，反应镜头只留一颗轻轻响起的钢琴音和很弱的风。最后一趟回到 D 大调，圆号和弦乐随两人接近而增强。终局的切断点在压缩和混响之后。

更新声音时可替换同名 MP3。采样为可选资源，构建时由 Vite 搜集。移除采样后，乐器使用合成音色，环境声与关键动作仍有反馈，缺少的真人笑声不会被合成语音替代。
