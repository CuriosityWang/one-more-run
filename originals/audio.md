# 《再来一次》V3.0 声音素材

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
| laugh_tease、laugh_warm | [manlaugh.wav](https://freesound.org/people/moxobna/sounds/44884/)，moxobna | 互相挑衅、大师赛与重逢追赶 |
| sob_quiet | [Crying Man](https://freesound.org/people/scottemoil/sounds/263776/)，scottemoil | 保留旧素材，V3 结尾不播放 |
| snap_rope | [43 Romper cuerda](https://freesound.org/people/checholio/sounds/443833/)，checholio | 手套在拉扯中脱开 |
| crowd_gasp | [Crowd gasping in surprise](https://freesound.org/people/ShangusBurger/sounds/764201/)，Shane Vincent（ShangusBurger） | 雪橇继续下滑时，人群的吸气声 |
| creak_grip | [Rope Cracking](https://freesound.org/people/bahaish/sounds/145786/)，bahaish | 拉紧与摩擦 |

乐器文件名中的数字是原音的 MIDI 键号。游戏按谱面音高选择最近的采样并调整播放速度。源文件的许可也见 [VSCO 授权文本](VSCO-LICENSE.txt)。持续风声、板刃摩擦、履带引擎、牵引环擦过夹板、雪靴卡扣、低频冲击、心跳及混响由 Web Audio 合成。

少年赛以钢琴和拨弦起步，成年赛加短弓，大师赛叠入低音提琴。葬礼把原来的 D 大调动机落到 D 小调。插销脱开时，低音与颤弓先动。阿川抬眼后节奏加快，追逐靠实际滑行时间和拉扯力度继续推进。入雾时配乐退去半秒，反应镜头只留一颗轻轻响起的钢琴音和很弱的风。最后一趟回到 D 大调，圆号和弦乐随两人接近而增强。终局的切断点在压缩和混响之后。

## 一起滑雪 · 晴雪同行

[《晴雪同行》](../src/snowSong.ts) 是为「一起滑雪」写的四拍二重奏。两组独立单音由 OpenAI Sound 生成。切片后校准音高和响度，收短尾音，转为 24 kHz 单声道 MP3。尼龙弦吉他使用 `nylon50`、`nylon57`、`nylon64`，木笛使用 `flute62`、`flute69`、`flute76`。这六个文件单独生成，与上表的 VSCO 样本分开记录。

选人、缓坡和下坡各从乐谱不同位置进入。起滑后吉他随速度增加拨弦，两人并肩时木笛的回应更清楚，停下来只留稀疏的吉他。山脚等天亮和坐缆车时配乐淡出。主线的逆龄赛和终幕钢琴各自保留原曲。

## Sound 动作音效

用 OpenAI Sound 生成 9 条干声，剪成 10 个 MP3。保留上表的乐器、人声和动作采样，游戏按章节预取新音效，封面不请求它们。

| 文件名（省略 .mp3） | 触发时机 |
| --- | --- |
| `snow_edge`、`snow_fan`、`snow_glove` | 横刹、雪浪和击中手套分开触发。雪浪按双方位置移动，回敬时扫向小满。插销落雪也复用一小段撞雪声。 |
| `ski_air`、`ski_landing` | 长跳起飞时掠过的风声和触地的碎雪声。普通雪坡和断崖的落地力度不同，俯身落地只叠一次定音鼓。 |
| `hitch_jolt`、`hitch_pin` | 前后履带碾过雪脊各一次冲击，车尾回弹后插销弹出。 |
| `brass_grab`、`wood_flex1`、`wood_flex2` | 黑手套攥紧把手后，木材的两次受力声与原有 `creak_grip` 交替播放，随拉力加快。 |

## 扬雪与回应

使用 OpenAI Sound 的虚构声线录制英文对白并保留中文字幕。[语音表](../src/voices.ts) 收录了 39 条对白和 4 声腾空欢呼的播放区间。相同的句子在不同年龄分别表演。录音经过剪辑和响度调整，游戏在说话时短暂压低配乐和滑雪声。

包内 77 个 MP3 包括 48 个 VSCO 乐器采样、6 个雪原乐器采样、18 个动作及非语言人声采样、4 个分章英文对白文件和 1 个腾空欢呼文件。

前两场扫雪时，音乐与持续滑雪声短暂让出空间。约 0.37 秒后，真正被雪击中才会有手套的闷响。约 1 秒时，少年小满用 `laugh_kid`，青年小满用 `laugh_tease`，声像随小满的位置变化。回敬成功时改用近处的 `laugh_warm`，对应阿川。躲开时只听见雪扫空。第三关与最后一场保留原有音乐节奏。终幕举手时，少年阿川喊出 “One more!”。静音后，风声和吸气先回来，老年阿川轻声再说一遍，随后响起钢琴。

更新声音时可替换同名 MP3。采样为可选资源，构建时由 Vite 搜集。移除采样后，乐器使用合成音色，环境声与关键动作仍有反馈，缺少的真人笑声不会被合成语音替代。

## 腾空欢呼

`en_air.mp3` 包含 Sound 用少年与青年角色声线生成的四声欢呼。第一关的小满在连跳第二跳欢呼，阿川在过溪时惊呼。第二关由阿川越桥时先出声，小满越过列车时拉长尾音。声像跟随人物位置，字幕对白优先，末弯重滑时跳过。
