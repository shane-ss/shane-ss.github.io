---
title: CAN 总线：两根线上的仲裁、帧和错误处理
tags:
  - CAN
  - CAN FD
  - SocketCAN
  - 总线协议
abbrlink: 415235557
date: 2026-12-17 14:00:00
toc: false
description: 两根线、没有主机，谁先说话靠逐位仲裁，ID 越小越优先。从电平、仲裁、帧格式、位时序到错误处理和 CAN FD，把 CAN 协议从头理一遍，最后给出调试清单。
---

{% story %}

{% page %}
<p class="st-eyebrow">CAN · 现场总线</p>
<p class="st-headline">两根线，<span class="st-grad">没有主机</span>。</p>
<p class="st-lead">CAN 上的每个节点都可以随时开口。两个节点同时说话也不会乱：总线会在几个位之内选出一个胜者，而且胜者发的那一帧一个位都不损坏。</p>
{% endpage %}

{% page %}
<p class="st-eyebrow">为什么总会忘</p>
<p class="st-headline">规则不多，<span class="st-grad">但环环相扣</span>。</p>
<p class="st-lead">“0 比 1 强”这一条规则，推出了仲裁、ACK、错误帧；“所有节点要在同一时刻采样”，推出了位时序和位填充。这篇就沿着这两条线走一遍，最后给出调试清单。</p>
{% endpage %}

{% page doc %}
# 物理层：差分信号和“线与”

CAN 用一对双绞线 **CAN_H** 和 **CAN_L**，看的是两根线的电压差，而不是对地电压，所以抗共模干扰能力很强。

| 逻辑值 | 名字 | CAN_H | CAN_L | 差分电压 |
| -- | -- | -- | -- | -- |
| 1 | **隐性**（recessive） | ≈ 2.5 V | ≈ 2.5 V | ≈ 0 V |
| 0 | **显性**（dominant） | ≈ 3.5 V | ≈ 1.5 V | ≈ 2 V |

收发器只主动驱动显性；隐性是“谁都不驱动”时，终端电阻把两根线拉到一起的结果。所以：

- **只要有一个节点发 0，总线就是 0**。这就是“线与”，也是后面一切机制的基础。
- 总线两端各接一个 **120 Ω 终端电阻**，既吸收反射，也负责把总线拉回隐性。断电时量 CAN_H 和 CAN_L 之间，应该是 **约 60 Ω**。
{% endpage %}

{% page %}
<p class="st-eyebrow">一条规则</p>
<p class="st-headline"><span class="st-grad">0 压过 1</span>。</p>
<p class="st-lead">每个节点一边发，一边读总线。发的是 1、读回来却是 0，就说明有别人在发 0。CAN 的仲裁、应答、报错，都是这条规则的不同用法。</p>
{% endpage %}

{% page %}
<p class="st-eyebrow">仲裁</p>
<p class="st-headline">同时开口，<span class="st-grad">ID 小的赢</span>。</p>
<p class="st-lead">总线空闲时，三个节点恰好同时开始发帧。往下翻，看它们怎么在标识符的 11 个位里分出胜负。</p>
{% endpage %}

<section>
{% stepdiagram 逐位仲裁 %}
<svg viewBox="0 0 640 340" role="img" aria-label="三个节点同时发送标识符，逐位仲裁，ID 最小的节点赢得总线">
  <text class="sd-muted" x="152.0" y="40" text-anchor="middle">SOF</text>
  <text class="sd-muted sd-mono" x="192.0" y="40" text-anchor="middle">b10</text>
  <text class="sd-muted sd-mono" x="232.0" y="40" text-anchor="middle">b9</text>
  <text class="sd-muted sd-mono" x="272.0" y="40" text-anchor="middle">b8</text>
  <text class="sd-muted sd-mono" x="312.0" y="40" text-anchor="middle">b7</text>
  <text class="sd-muted sd-mono" x="352.0" y="40" text-anchor="middle">b6</text>
  <text class="sd-muted sd-mono" x="392.0" y="40" text-anchor="middle">b5</text>
  <text class="sd-muted sd-mono" x="432.0" y="40" text-anchor="middle">b4</text>
  <text class="sd-muted sd-mono" x="472.0" y="40" text-anchor="middle">b3</text>
  <text class="sd-muted sd-mono" x="512.0" y="40" text-anchor="middle">b2</text>
  <text class="sd-muted sd-mono" x="552.0" y="40" text-anchor="middle">b1</text>
  <text class="sd-muted sd-mono" x="592.0" y="40" text-anchor="middle">b0</text>
  <g class="sd-row sd-blue" data-active="1"><rect x="133" y="48" width="38" height="266" rx="8"/></g>
  <g class="sd-row sd-blue" data-active="2"><rect x="173" y="48" width="118" height="266" rx="8"/></g>
  <g class="sd-row sd-blue" data-active="3"><rect x="293" y="48" width="38" height="266" rx="8"/></g>
  <g class="sd-row sd-blue" data-active="4"><rect x="333" y="48" width="158" height="266" rx="8"/></g>
  <g class="sd-row sd-blue" data-active="5"><rect x="493" y="48" width="38" height="266" rx="8"/></g>
  <g class="sd-row sd-blue" data-active="6"><rect x="533" y="48" width="78" height="266" rx="8"/></g>
  <g class="sd-node sd-green" data-active="6">
    <rect x="20" y="60" width="100" height="36" rx="10"/>
    <text class="sd-label" x="44" y="83" text-anchor="middle">A</text>
    <text class="sd-sub sd-mono" x="88" y="82" text-anchor="middle">ID 0x123</text>
  </g>
  <g class="sd-row" data-show="1-"><rect x="136" y="63" width="32" height="30" rx="7"/><text class="sd-mono" x="152.0" y="83" text-anchor="middle">0</text></g>
  <g class="sd-row" data-show="2-"><rect x="176" y="63" width="32" height="30" rx="7"/><text class="sd-mono" x="192.0" y="83" text-anchor="middle">0</text></g>
  <g class="sd-row" data-show="2-"><rect x="216" y="63" width="32" height="30" rx="7"/><text class="sd-mono" x="232.0" y="83" text-anchor="middle">0</text></g>
  <g class="sd-row" data-show="2-"><rect x="256" y="63" width="32" height="30" rx="7"/><text class="sd-mono" x="272.0" y="83" text-anchor="middle">1</text></g>
  <g class="sd-row" data-show="3-"><rect x="296" y="63" width="32" height="30" rx="7"/><text class="sd-mono" x="312.0" y="83" text-anchor="middle">0</text></g>
  <g class="sd-row" data-show="4-"><rect x="336" y="63" width="32" height="30" rx="7"/><text class="sd-mono" x="352.0" y="83" text-anchor="middle">0</text></g>
  <g class="sd-row" data-show="4-"><rect x="376" y="63" width="32" height="30" rx="7"/><text class="sd-mono" x="392.0" y="83" text-anchor="middle">1</text></g>
  <g class="sd-row" data-show="4-"><rect x="416" y="63" width="32" height="30" rx="7"/><text class="sd-mono" x="432.0" y="83" text-anchor="middle">0</text></g>
  <g class="sd-row" data-show="4-"><rect x="456" y="63" width="32" height="30" rx="7"/><text class="sd-mono" x="472.0" y="83" text-anchor="middle">0</text></g>
  <g class="sd-row" data-show="5-"><rect x="496" y="63" width="32" height="30" rx="7"/><text class="sd-mono" x="512.0" y="83" text-anchor="middle">0</text></g>
  <g class="sd-row" data-show="6-"><rect x="536" y="63" width="32" height="30" rx="7"/><text class="sd-mono" x="552.0" y="83" text-anchor="middle">1</text></g>
  <g class="sd-row" data-show="6-"><rect x="576" y="63" width="32" height="30" rx="7"/><text class="sd-mono" x="592.0" y="83" text-anchor="middle">1</text></g>
  <g class="sd-node sd-purple" data-active="5-">
    <rect x="20" y="104" width="100" height="36" rx="10"/>
    <text class="sd-label" x="44" y="127" text-anchor="middle">B</text>
    <text class="sd-sub sd-mono" x="88" y="126" text-anchor="middle">ID 0x125</text>
  </g>
  <g class="sd-row" data-show="1-"><rect x="136" y="107" width="32" height="30" rx="7"/><text class="sd-mono" x="152.0" y="127" text-anchor="middle">0</text></g>
  <g class="sd-row" data-show="2-"><rect x="176" y="107" width="32" height="30" rx="7"/><text class="sd-mono" x="192.0" y="127" text-anchor="middle">0</text></g>
  <g class="sd-row" data-show="2-"><rect x="216" y="107" width="32" height="30" rx="7"/><text class="sd-mono" x="232.0" y="127" text-anchor="middle">0</text></g>
  <g class="sd-row" data-show="2-"><rect x="256" y="107" width="32" height="30" rx="7"/><text class="sd-mono" x="272.0" y="127" text-anchor="middle">1</text></g>
  <g class="sd-row" data-show="3-"><rect x="296" y="107" width="32" height="30" rx="7"/><text class="sd-mono" x="312.0" y="127" text-anchor="middle">0</text></g>
  <g class="sd-row" data-show="4-"><rect x="336" y="107" width="32" height="30" rx="7"/><text class="sd-mono" x="352.0" y="127" text-anchor="middle">0</text></g>
  <g class="sd-row" data-show="4-"><rect x="376" y="107" width="32" height="30" rx="7"/><text class="sd-mono" x="392.0" y="127" text-anchor="middle">1</text></g>
  <g class="sd-row" data-show="4-"><rect x="416" y="107" width="32" height="30" rx="7"/><text class="sd-mono" x="432.0" y="127" text-anchor="middle">0</text></g>
  <g class="sd-row" data-show="4-"><rect x="456" y="107" width="32" height="30" rx="7"/><text class="sd-mono" x="472.0" y="127" text-anchor="middle">0</text></g>
  <g class="sd-row sd-orange" data-show="5-" data-active="5-"><rect x="496" y="107" width="32" height="30" rx="7"/><text class="sd-mono" x="512.0" y="127" text-anchor="middle">1</text></g>
  <text class="sd-muted" x="540" y="127" data-show="5-">→ 退出</text>
  <g class="sd-node sd-orange" data-active="3-">
    <rect x="20" y="148" width="100" height="36" rx="10"/>
    <text class="sd-label" x="44" y="171" text-anchor="middle">C</text>
    <text class="sd-sub sd-mono" x="88" y="170" text-anchor="middle">ID 0x1A0</text>
  </g>
  <g class="sd-row" data-show="1-"><rect x="136" y="151" width="32" height="30" rx="7"/><text class="sd-mono" x="152.0" y="171" text-anchor="middle">0</text></g>
  <g class="sd-row" data-show="2-"><rect x="176" y="151" width="32" height="30" rx="7"/><text class="sd-mono" x="192.0" y="171" text-anchor="middle">0</text></g>
  <g class="sd-row" data-show="2-"><rect x="216" y="151" width="32" height="30" rx="7"/><text class="sd-mono" x="232.0" y="171" text-anchor="middle">0</text></g>
  <g class="sd-row" data-show="2-"><rect x="256" y="151" width="32" height="30" rx="7"/><text class="sd-mono" x="272.0" y="171" text-anchor="middle">1</text></g>
  <g class="sd-row sd-orange" data-show="3-" data-active="3-"><rect x="296" y="151" width="32" height="30" rx="7"/><text class="sd-mono" x="312.0" y="171" text-anchor="middle">1</text></g>
  <text class="sd-muted" x="340" y="171" data-show="3-">发 1 却读到 0 → 退出，改为接收</text>
  <g class="sd-node sd-blue"><rect x="20" y="210" width="100" height="36" rx="10"/><text class="sd-label" x="70" y="233" text-anchor="middle">总线</text></g>
  <g class="sd-row sd-blue" data-show="1-" data-active="1-"><rect x="136" y="213" width="32" height="30" rx="7"/><text class="sd-mono" x="152.0" y="233" text-anchor="middle">0</text></g>
  <g class="sd-row sd-blue" data-show="2-" data-active="2-"><rect x="176" y="213" width="32" height="30" rx="7"/><text class="sd-mono" x="192.0" y="233" text-anchor="middle">0</text></g>
  <g class="sd-row sd-blue" data-show="2-" data-active="2-"><rect x="216" y="213" width="32" height="30" rx="7"/><text class="sd-mono" x="232.0" y="233" text-anchor="middle">0</text></g>
  <g class="sd-row sd-blue" data-show="2-" data-active="2-"><rect x="256" y="213" width="32" height="30" rx="7"/><text class="sd-mono" x="272.0" y="233" text-anchor="middle">1</text></g>
  <g class="sd-row sd-blue" data-show="3-" data-active="3-"><rect x="296" y="213" width="32" height="30" rx="7"/><text class="sd-mono" x="312.0" y="233" text-anchor="middle">0</text></g>
  <g class="sd-row sd-blue" data-show="4-" data-active="4-"><rect x="336" y="213" width="32" height="30" rx="7"/><text class="sd-mono" x="352.0" y="233" text-anchor="middle">0</text></g>
  <g class="sd-row sd-blue" data-show="4-" data-active="4-"><rect x="376" y="213" width="32" height="30" rx="7"/><text class="sd-mono" x="392.0" y="233" text-anchor="middle">1</text></g>
  <g class="sd-row sd-blue" data-show="4-" data-active="4-"><rect x="416" y="213" width="32" height="30" rx="7"/><text class="sd-mono" x="432.0" y="233" text-anchor="middle">0</text></g>
  <g class="sd-row sd-blue" data-show="4-" data-active="4-"><rect x="456" y="213" width="32" height="30" rx="7"/><text class="sd-mono" x="472.0" y="233" text-anchor="middle">0</text></g>
  <g class="sd-row sd-blue" data-show="5-" data-active="5-"><rect x="496" y="213" width="32" height="30" rx="7"/><text class="sd-mono" x="512.0" y="233" text-anchor="middle">0</text></g>
  <g class="sd-row sd-blue" data-show="6-" data-active="6-"><rect x="536" y="213" width="32" height="30" rx="7"/><text class="sd-mono" x="552.0" y="233" text-anchor="middle">1</text></g>
  <g class="sd-row sd-blue" data-show="6-" data-active="6-"><rect x="576" y="213" width="32" height="30" rx="7"/><text class="sd-mono" x="592.0" y="233" text-anchor="middle">1</text></g>
  <text class="sd-muted" x="120" y="266" text-anchor="end">隐性 1</text>
  <text class="sd-muted" x="120" y="296" text-anchor="end">显性 0</text>
  <path class="sd-wave" d="M126,262 H132" />
  <path class="sd-wave" data-show="1-" d="M132,262 V292 H172"/>
  <path class="sd-wave" data-show="2-" d="M172,292 V292 H212"/>
  <path class="sd-wave" data-show="2-" d="M212,292 V292 H252"/>
  <path class="sd-wave" data-show="2-" d="M252,292 V262 H292"/>
  <path class="sd-wave" data-show="3-" d="M292,262 V292 H332"/>
  <path class="sd-wave" data-show="4-" d="M332,292 V292 H372"/>
  <path class="sd-wave" data-show="4-" d="M372,292 V262 H412"/>
  <path class="sd-wave" data-show="4-" d="M412,262 V292 H452"/>
  <path class="sd-wave" data-show="4-" d="M452,292 V292 H492"/>
  <path class="sd-wave" data-show="5-" d="M492,292 V292 H532"/>
  <path class="sd-wave" data-show="6-" d="M532,292 V262 H572"/>
  <path class="sd-wave" data-show="6-" d="M572,262 V262 H612"/>
  <text class="sd-label" x="320" y="334" text-anchor="middle" data-show="6">A（0x123）赢得总线，B、C 等这一帧发完再重试</text>
</svg>
<ol>
  <li>总线空闲后，A、B、C 同时发出帧起始 <b>SOF</b>（一个显性位），所有节点以这个下降沿对齐。接下来从高位到低位发 11 位标识符。</li>
  <li>前 3 位三个节点发的一样，总线上的值和各自发的值相同，大家都继续。</li>
  <li>第 4 位（b7）：A、B 发 0，C 发 1。总线是 0，C 读回来和自己发的不一致，知道有更优先的帧，<b>立刻停止发送，转为接收</b>。这不算错误。</li>
  <li>b6 到 b3，A 和 B 仍然一样。</li>
  <li>b2：A 发 0，B 发 1。B 输掉仲裁，转为接收。</li>
  <li>A 发完标识符，继续发控制段和数据。整个过程中总线上始终是 A 的帧，<b>一个位都没被破坏</b>，所以叫“非破坏性仲裁”。B、C 等这一帧结束后自动重发。</li>
</ol>
{% endstepdiagram %}
</section>

{% page doc %}
## 仲裁的几个推论

- **ID 越小，优先级越高**。ID 不是“节点地址”，而是“这条消息是什么”，同一个 ID 在一个网络里只能由一个节点发，否则两个节点会一路相同直到数据段才冲突，变成错误。
- 同一个 ID，**数据帧赢远程帧**（RTR 位：数据帧是 0，远程帧是 1）；同一个基本 ID，**标准帧赢扩展帧**（扩展帧在那个位置发的是隐性的 SRR）。
- 仲裁要求每一位在整条总线上传一个来回之后才采样，所以**位越短，总线越短**。常见的经验值：

| 波特率 | 大致最大长度 |
| -- | -- |
| 1 Mbit/s | 约 40 m |
| 500 kbit/s | 约 100 m |
| 250 kbit/s | 约 250 m |
| 125 kbit/s | 约 500 m |
{% endpage %}

{% page %}
<p class="st-eyebrow">帧格式</p>
<p class="st-headline">一帧最多 <span class="st-grad">8 字节</span>，开销 44 位。</p>
<p class="st-lead">经典 CAN 的标准数据帧：除去填充位，长度是 44 + 8 × 数据字节数。往下翻，一段一段看。</p>
{% endpage %}

<section>
{% stepdiagram 标准数据帧 %}
<svg viewBox="0 0 640 330" role="img" aria-label="CAN 标准数据帧的各个字段">
  <g class="sd-node sd-blue" data-active="2,1">
    <rect x="20" y="60" width="52" height="62" rx="10"/>
    <text class="sd-label" x="46" y="88" text-anchor="middle">SOF</text>
    <text class="sd-sub sd-mono" x="46" y="108" text-anchor="middle">1 位</text>
  </g>
  <g class="sd-node sd-blue" data-active="3,1">
    <rect x="72" y="60" width="150" height="62" rx="10"/>
    <text class="sd-label" x="147" y="88" text-anchor="middle">标识符 ID</text>
    <text class="sd-sub sd-mono" x="147" y="108" text-anchor="middle">11 位</text>
  </g>
  <g class="sd-node sd-blue" data-active="3,1">
    <rect x="222" y="60" width="50" height="62" rx="10"/>
    <text class="sd-label" x="247" y="88" text-anchor="middle">RTR</text>
    <text class="sd-sub sd-mono" x="247" y="108" text-anchor="middle">1 位</text>
  </g>
  <g class="sd-node sd-purple" data-active="4,1">
    <rect x="272" y="60" width="50" height="62" rx="10"/>
    <text class="sd-label" x="297" y="88" text-anchor="middle">IDE</text>
    <text class="sd-sub sd-mono" x="297" y="108" text-anchor="middle">1 位</text>
  </g>
  <g class="sd-node sd-purple" data-active="4,1">
    <rect x="322" y="60" width="50" height="62" rx="10"/>
    <text class="sd-label" x="347" y="88" text-anchor="middle">r0</text>
    <text class="sd-sub sd-mono" x="347" y="108" text-anchor="middle">1 位</text>
  </g>
  <g class="sd-node sd-purple" data-active="4,1">
    <rect x="372" y="60" width="76" height="62" rx="10"/>
    <text class="sd-label" x="410" y="88" text-anchor="middle">DLC</text>
    <text class="sd-sub sd-mono" x="410" y="108" text-anchor="middle">4 位</text>
  </g>
  <g class="sd-node sd-green" data-active="5,1">
    <rect x="448" y="60" width="172" height="62" rx="10"/>
    <text class="sd-label" x="534" y="88" text-anchor="middle">数据</text>
    <text class="sd-sub sd-mono" x="534" y="108" text-anchor="middle">0~64 位</text>
  </g>
  <g class="sd-node sd-orange" data-active="6,1">
    <rect x="20" y="190" width="170" height="62" rx="10"/>
    <text class="sd-label" x="105" y="218" text-anchor="middle">CRC</text>
    <text class="sd-sub sd-mono" x="105" y="238" text-anchor="middle">15 位</text>
  </g>
  <g class="sd-node sd-orange" data-active="6,1">
    <rect x="200" y="190" width="52" height="62" rx="10"/>
    <text class="sd-label" x="226" y="218" text-anchor="middle">界定</text>
    <text class="sd-sub sd-mono" x="226" y="238" text-anchor="middle">1 位</text>
  </g>
  <g class="sd-node sd-blue" data-active="7,1">
    <rect x="262" y="190" width="56" height="62" rx="10"/>
    <text class="sd-label" x="290" y="218" text-anchor="middle">ACK</text>
    <text class="sd-sub sd-mono" x="290" y="238" text-anchor="middle">1 位</text>
  </g>
  <g class="sd-node sd-blue" data-active="7,1">
    <rect x="328" y="190" width="52" height="62" rx="10"/>
    <text class="sd-label" x="354" y="218" text-anchor="middle">界定</text>
    <text class="sd-sub sd-mono" x="354" y="238" text-anchor="middle">1 位</text>
  </g>
  <g class="sd-node sd-purple" data-active="8,1">
    <rect x="390" y="190" width="120" height="62" rx="10"/>
    <text class="sd-label" x="450" y="218" text-anchor="middle">EOF</text>
    <text class="sd-sub sd-mono" x="450" y="238" text-anchor="middle">7 位</text>
  </g>
  <g class="sd-node sd-purple" data-active="8,1">
    <rect x="520" y="190" width="100" height="62" rx="10"/>
    <text class="sd-label" x="570" y="218" text-anchor="middle">帧间隔</text>
    <text class="sd-sub sd-mono" x="570" y="238" text-anchor="middle">3 位</text>
  </g>
  <g data-show="3">
    <path class="sd-brace" d="M72,52 v-8 H272 v8"/>
    <text class="sd-muted" x="172" y="38" text-anchor="middle">仲裁段：谁更优先</text>
  </g>
  <g data-show="4">
    <path class="sd-brace" d="M272,52 v-8 H448 v8"/>
    <text class="sd-muted" x="360" y="38" text-anchor="middle">控制段：帧格式 + 长度</text>
  </g>
  <g data-show="5">
    <path class="sd-brace" d="M448,52 v-8 H620 v8"/>
    <text class="sd-muted" x="534" y="38" text-anchor="middle">数据段：0~8 字节</text>
  </g>
  <g data-show="6">
    <path class="sd-brace" d="M20,182 v-8 H252 v8"/>
    <text class="sd-muted" x="136" y="168" text-anchor="middle">CRC 段</text>
  </g>
  <g data-show="7">
    <path class="sd-brace" d="M262,182 v-8 H380 v8"/>
    <text class="sd-muted" x="321" y="168" text-anchor="middle">ACK 段</text>
  </g>
  <g data-show="8">
    <path class="sd-brace" d="M390,182 v-8 H620 v8"/>
    <text class="sd-muted" x="505" y="168" text-anchor="middle">帧尾，固定隐性</text>
  </g>
  <g data-show="1,9">
    <path class="sd-wire sd-orange is-static" d="M20,140 H620" data-active="9"/>
    <text class="sd-muted" x="320" y="160" text-anchor="middle">SOF 到 CRC 序列：位填充区（每 5 个相同位插 1 个反相位）</text>
    <path class="sd-brace sd-orange" d="M20,264 v8 H190 v-8"/>
    <text class="sd-muted" x="105" y="292" text-anchor="middle">仍在填充区</text>
    <text class="sd-muted" x="440" y="292" text-anchor="middle">从 CRC 界定起格式固定，不再填充</text>
  </g>
</svg>
<ol>
  <li>一个标准数据帧从左到右、从上到下依次发出。数据段 8 字节时一共 108 位，再加上位填充，在 500 kbit/s 下大约 0.25 ms。</li>
  <li><b>SOF</b>：1 个显性位。总线从空闲变成显性，所有节点在这个下降沿上做“硬同步”，把位时钟对齐。</li>
  <li><b>仲裁段</b>：11 位标识符 + <b>RTR</b>。RTR 为 0 是数据帧，为 1 是远程帧（请求别人发这个 ID 的数据，现在很少用）。</li>
  <li><b>控制段</b>：<b>IDE</b> 为 0 表示标准帧；r0 保留；<b>DLC</b> 4 位，表示数据字节数 0~8（经典 CAN 里写 9~15 也按 8 处理）。</li>
  <li><b>数据段</b>：0~8 字节，每个字节高位先发。</li>
  <li><b>CRC 段</b>：15 位 CRC，覆盖从 SOF 到数据段的所有位；后面跟 1 个隐性的界定位。</li>
  <li><b>ACK 段</b>：发送方在 ACK 槽发隐性，<b>任何一个正确收到这帧的节点</b>都在这一位拉成显性。发送方读到显性，就知道“至少有一个人收到了”，但不知道是谁。</li>
  <li><b>帧尾</b>：7 个隐性位的 EOF，之后是 3 个隐性位的帧间隔，然后总线回到空闲，下一轮仲裁开始。</li>
  <li><b>位填充</b>：从 SOF 到 CRC 序列，发送方每发 5 个相同的位，就自动插入 1 个相反的位，接收方再删掉。这样信号里一定有足够的跳变用来同步。反过来，<b>连续 6 个相同的位在正常帧里不可能出现</b>，错误帧正是利用这一点。</li>
</ol>
{% endstepdiagram %}
</section>

{% page doc %}
## 扩展帧

标准帧的 ID 是 11 位，扩展帧是 **29 位**，在原来 RTR 的位置插入了几个位：

```text
标准帧：SOF | ID[10:0]                              | RTR | IDE=0 | r0      | DLC | ...
扩展帧：SOF | ID[28:18] | SRR=1 | IDE=1 | ID[17:0]  | RTR | r1    | r0      | DLC | ...
```

- **SRR** 固定发隐性，占住标准帧里 RTR 的位置；**IDE** 为 1 表示后面还有 18 位 ID。
- 两种帧可以在同一条总线上混用，仲裁照常进行。
- 写驱动或用 SocketCAN 时，扩展帧要带上标志位（Linux 里是 `CAN_EFF_FLAG`），否则 ID 的高位会被截掉。
{% endpage %}

{% page %}
<p class="st-eyebrow">位时序</p>
<p class="st-headline">没有时钟线，<span class="st-grad">怎么对齐</span>？</p>
<p class="st-lead">CAN 只有数据，没有单独的时钟。每个节点用自己的晶振，把一个位切成若干个时间量子（TQ），在约定的位置采样，再靠信号里的跳变不断校准。</p>
{% endpage %}

<section>
{% stepdiagram 一个位的内部 %}
<svg viewBox="0 0 640 330" role="img" aria-label="一个 CAN 位被分成若干时间量子：同步段、传播段、相位段 1、相位段 2，采样点在相位段 1 末尾">
  <text class="sd-label" x="320" y="26" text-anchor="middle">一个位 = 20 个 TQ</text>
  <text class="sd-muted sd-mono" x="320" y="46" text-anchor="middle">40 MHz ÷ BRP 4 → TQ = 100 ns，20 TQ = 2 µs → 500 kbit/s</text>
  <rect class="sd-bit sd-blue" x="42" y="120" width="24" height="40" rx="6" data-active="2,6"/>
  <rect class="sd-bit sd-purple" x="70" y="120" width="24" height="40" rx="6" data-active="3,6"/>
  <rect class="sd-bit sd-purple" x="98" y="120" width="24" height="40" rx="6" data-active="3,6"/>
  <rect class="sd-bit sd-purple" x="126" y="120" width="24" height="40" rx="6" data-active="3,6"/>
  <rect class="sd-bit sd-purple" x="154" y="120" width="24" height="40" rx="6" data-active="3,6"/>
  <rect class="sd-bit sd-purple" x="182" y="120" width="24" height="40" rx="6" data-active="3,6"/>
  <rect class="sd-bit sd-purple" x="210" y="120" width="24" height="40" rx="6" data-active="3,6"/>
  <rect class="sd-bit sd-purple" x="238" y="120" width="24" height="40" rx="6" data-active="3,6"/>
  <rect class="sd-bit sd-green" x="266" y="120" width="24" height="40" rx="6" data-active="4,6"/>
  <rect class="sd-bit sd-green" x="294" y="120" width="24" height="40" rx="6" data-active="4,6"/>
  <rect class="sd-bit sd-green" x="322" y="120" width="24" height="40" rx="6" data-active="4,6"/>
  <rect class="sd-bit sd-green" x="350" y="120" width="24" height="40" rx="6" data-active="4,6"/>
  <rect class="sd-bit sd-green" x="378" y="120" width="24" height="40" rx="6" data-active="4,6"/>
  <rect class="sd-bit sd-green" x="406" y="120" width="24" height="40" rx="6" data-active="4,6"/>
  <rect class="sd-bit sd-green" x="434" y="120" width="24" height="40" rx="6" data-active="4,6"/>
  <rect class="sd-bit sd-green" x="462" y="120" width="24" height="40" rx="6" data-active="4,6"/>
  <rect class="sd-bit sd-orange" x="490" y="120" width="24" height="40" rx="6" data-active="5,6"/>
  <rect class="sd-bit sd-orange" x="518" y="120" width="24" height="40" rx="6" data-active="5,6"/>
  <rect class="sd-bit sd-orange" x="546" y="120" width="24" height="40" rx="6" data-active="5,6"/>
  <rect class="sd-bit sd-orange" x="574" y="120" width="24" height="40" rx="6" data-active="5,6"/>
  <g class="sd-blue" data-show="2-">
    <path class="sd-brace" d="M42,172 v8 H66 v-8"/>
    <text class="sd-label" x="54.0" y="202" text-anchor="middle">Sync</text>
    <text class="sd-sub" x="54.0" y="220" text-anchor="middle">1</text>
  </g>
  <g class="sd-purple" data-show="3-">
    <path class="sd-brace" d="M70,172 v8 H262 v-8"/>
    <text class="sd-label" x="166.0" y="202" text-anchor="middle">Prop_Seg</text>
    <text class="sd-sub" x="166.0" y="220" text-anchor="middle">7 TQ</text>
  </g>
  <g class="sd-green" data-show="4-">
    <path class="sd-brace" d="M266,172 v8 H486 v-8"/>
    <text class="sd-label" x="376.0" y="202" text-anchor="middle">Phase_Seg1</text>
    <text class="sd-sub" x="376.0" y="220" text-anchor="middle">8 TQ</text>
  </g>
  <g class="sd-orange" data-show="5-">
    <path class="sd-brace" d="M490,172 v8 H598 v-8"/>
    <text class="sd-label" x="544.0" y="202" text-anchor="middle">Phase_Seg2</text>
    <text class="sd-sub" x="544.0" y="220" text-anchor="middle">4 TQ</text>
  </g>
  <g data-show="4-5"><path class="sd-brace" d="M70,110 v-8 H486 v8"/><text class="sd-muted" x="278.0" y="96" text-anchor="middle">TSEG1 = 15（很多控制器把这两段合成一个寄存器）</text></g>
  <g class="sd-orange" data-show="4-">
    <path class="sd-wire sd-orange is-static" d="M488,258 V168" data-active="4-"/>
    <text class="sd-label" x="488" y="280" text-anchor="middle">采样点 16/20 = 80%</text>
  </g>
  <g data-show="6">
    <path class="sd-wire sd-blue is-static" d="M96,80 V116" data-active="6"/>
    <text class="sd-mono" x="102" y="92">边沿晚到 1 TQ</text>
    <rect class="sd-bit sd-green" x="602" y="120" width="24" height="40" rx="6" data-active="6" style="stroke-dasharray:3 3"/>
    <text class="sd-mono" x="614.0" y="112" text-anchor="middle">+1</text>
  </g>
</svg>
<ol>
  <li>控制器把输入时钟分频得到 <b>TQ</b>（时间量子）：TQ = BRP ÷ f<sub>clk</sub>。一个位由若干个 TQ 组成，这里是 20 个，正好 500 kbit/s。</li>
  <li><b>Sync_Seg</b>：固定 1 个 TQ。正常情况下，位与位之间的跳变边沿应该落在这一段里。</li>
  <li><b>Prop_Seg</b>：补偿物理延迟，包括收发器延迟和信号在线上来回传播的时间。仲裁时你要读到最远那个节点的位，所以这一段跟总线长度有关。</li>
  <li><b>Phase_Seg1</b>：结束的那一刻就是<b>采样点</b>，这里是 80%。采样点靠后，留给传播和振铃的余量更多；常见取值在 75%~87.5%，<b>同一条总线上的节点最好设成一致</b>。</li>
  <li><b>Phase_Seg2</b>：采样之后的部分，给控制器处理采样结果，也给下一步的重同步留出可以缩短的空间。</li>
  <li><b>重同步</b>：边沿没落在 Sync_Seg 里，说明两边时钟有偏差。边沿晚到，就把 Phase_Seg1 拉长，这一位整体变长；边沿早到，就把 Phase_Seg2 缩短。每次最多调整 <b>SJW</b> 个 TQ。位填充保证了最多 10 位就会有一次跳变可用来校准。</li>
</ol>
{% endstepdiagram %}
</section>

{% page doc %}
## 位时序怎么算

```text
波特率 = f_clk / (BRP × (1 + TSEG1 + TSEG2))
```

- `TSEG1` = Prop_Seg + Phase_Seg1，很多控制器只给这一个寄存器字段；`TSEG2` = Phase_Seg2。
- 采样点 = (1 + TSEG1) ÷ (1 + TSEG1 + TSEG2)。
- 同样的波特率可以有很多组合。一般优先让**每位 TQ 数多一些**（例如 10~25 个），采样点更容易调准。
- `SJW` 通常取 1 到 Phase_Seg2 之间，晶振精度差、总线长的系统取大一点。

例子：f<sub>clk</sub> = 40 MHz，BRP = 4，TSEG1 = 15，TSEG2 = 4，SJW = 1：

```text
TQ = 4 / 40 MHz = 100 ns
一位 = 1 + 15 + 4 = 20 TQ = 2 µs  →  500 kbit/s
采样点 = 16 / 20 = 80%
```

驱动里最容易出错的是 **f<sub>clk</sub>**：寄存器值算对了，但控制器实际拿到的时钟和你以为的不一样，结果波特率整体偏了。用示波器量一位的宽度（500 kbit/s 应该是 2 µs）就能马上看出来。
{% endpage %}

{% page %}
<p class="st-eyebrow">错误处理</p>
<p class="st-headline">发现错误，<span class="st-grad">当场喊停</span>。</p>
<p class="st-lead">每个节点都在检查总线上的每一帧。任何一个节点发现问题，就发一个错误帧把这帧作废，发送方随后自动重发。</p>
{% endpage %}

{% page doc %}
# 五种错误

| 错误 | 谁能发现 | 怎么发现 |
| -- | -- | -- |
| **位错误** | 发送方 | 发的和读回来的不一样（仲裁段和 ACK 槽除外） |
| **填充错误** | 所有节点 | 填充区里出现了 6 个连续相同的位 |
| **CRC 错误** | 接收方 | 自己算的 CRC 和收到的不一样 |
| **格式错误** | 所有节点 | 固定格式的位（CRC 界定、ACK 界定、EOF）出现了显性 |
| **ACK 错误** | 发送方 | ACK 槽里没人拉成显性 |

发现错误的节点会发**错误帧**：先是 6 个连续的显性位（错误标志），这故意违反了位填充规则，于是总线上其他节点也会检测到填充错误，跟着发自己的错误标志；最后是 8 个隐性位的错误界定符。结果是：这一帧在**所有节点上同时作废**，不会出现一部分节点收到、一部分没收到的情况。
{% endpage %}

{% page %}
<p class="st-eyebrow">故障隔离</p>
<p class="st-headline">坏节点，<span class="st-grad">自己退场</span>。</p>
<p class="st-lead">如果某个节点自己坏了，一直发错误帧，整条总线就瘫了。所以每个节点都记着两个计数器，错得越多，权力越小，最后自己断开。</p>
{% endpage %}

<section>
{% stepdiagram 错误状态 %}
<svg viewBox="0 0 640 340" role="img" aria-label="CAN 节点的三种错误状态：主动错误、被动错误、离线，以及它们之间的转换">
  <g class="sd-node sd-green" data-active="1,5">
    <rect x="20" y="70" width="170" height="96" rx="16"/>
    <text class="sd-label" x="105" y="102" text-anchor="middle">Error Active</text>
    <text class="sd-sub" x="105" y="122" text-anchor="middle">主动错误</text>
    <text class="sd-sub sd-mono" x="105" y="148" text-anchor="middle">TEC、REC ≤ 127</text>
  </g>
  <g class="sd-node sd-orange" data-active="2-3">
    <rect x="235" y="70" width="170" height="96" rx="16"/>
    <text class="sd-label" x="320" y="102" text-anchor="middle">Error Passive</text>
    <text class="sd-sub" x="320" y="122" text-anchor="middle">被动错误</text>
    <text class="sd-sub sd-mono" x="320" y="148" text-anchor="middle">TEC 或 REC > 127</text>
  </g>
  <g class="sd-node sd-purple" data-active="4">
    <rect x="450" y="70" width="170" height="96" rx="16"/>
    <text class="sd-label" x="535" y="102" text-anchor="middle">Bus Off</text>
    <text class="sd-sub" x="535" y="122" text-anchor="middle">离线</text>
    <text class="sd-sub sd-mono" x="535" y="148" text-anchor="middle">TEC > 255</text>
  </g>
  <path class="sd-wire sd-orange" data-active="2" d="M190,100 H231"/>
  <text class="sd-muted" x="212" y="90" text-anchor="middle">&gt;127</text>
  <path class="sd-wire sd-green" data-active="3" d="M235,136 H194"/>
  <text class="sd-muted" x="212" y="156" text-anchor="middle">≤127</text>
  <path class="sd-wire sd-purple" data-active="4" d="M405,118 H446"/>
  <text class="sd-muted" x="427" y="108" text-anchor="middle">&gt;255</text>
  <path class="sd-wire sd-green" data-active="5" d="M535,166 V214 H105 V170"/>
  <text class="sd-muted" x="320" y="232" text-anchor="middle">检测到 128 × 11 个连续隐性位（多数控制器还要软件允许），计数器清零</text>
  <g data-show="1"><text class="sd-mono" x="20" y="290">错误标志 = 6 个显性位</text><text class="sd-muted" x="20" y="310">强行打断这帧，所有人都知道出错了</text></g>
  <g data-show="2-3"><text class="sd-mono" x="320" y="290" text-anchor="middle">错误标志 = 6 个隐性位</text><text class="sd-muted" x="320" y="310" text-anchor="middle">不打扰别人；发完一帧还要多等 8 位</text></g>
  <g data-show="4"><text class="sd-mono" x="620" y="290" text-anchor="end">不收也不发</text><text class="sd-muted" x="620" y="310" text-anchor="end">和总线断开，保护其他节点</text></g>
  <g class="sd-token sd-blue" data-pos="1:105,40 2:320,40 3:105,40 4:535,40 5:105,40">
    <rect x="-70" y="-13" width="140" height="26" rx="13"/>
    <text class="sd-mono" x="0" y="4" text-anchor="middle" data-show="1">TEC 0 · REC 0</text>
    <text class="sd-mono" x="0" y="4" text-anchor="middle" data-show="2">TEC 136</text>
    <text class="sd-mono" x="0" y="4" text-anchor="middle" data-show="3">TEC 120</text>
    <text class="sd-mono" x="0" y="4" text-anchor="middle" data-show="4">TEC 256</text>
    <text class="sd-mono" x="0" y="4" text-anchor="middle" data-show="5">TEC 0 · REC 0</text>
  </g>
</svg>
<ol>
  <li>每个节点有发送错误计数 <b>TEC</b> 和接收错误计数 <b>REC</b>。大致规则：发送出错 TEC +8，接收出错 REC +1，成功一次就减 1。刚上电是 <b>Error Active</b>，出错时发 6 个显性位的“主动”错误标志。</li>
  <li>任何一个计数器超过 127，进入 <b>Error Passive</b>。这时它的错误标志改成 6 个隐性位，不会再打断别人的帧；每次发完一帧还要多等 8 位才能再发，把总线让给别人。</li>
  <li>后面成功收发、计数器都降回 127 以下，自动回到 Error Active。</li>
  <li>TEC 超过 255，进入 <b>Bus Off</b>：不再收发，相当于把自己从总线上摘掉。</li>
  <li>恢复：检测到 128 次“11 个连续隐性位”（总线确实安静过），才能回到 Error Active，计数器清零。很多控制器还要求软件明确发起恢复，Linux 里对应 <code>restart-ms</code> 或手动 <code>ip link set can0 type can restart</code>。</li>
</ol>
{% endstepdiagram %}
</section>

{% page %}
<p class="st-eyebrow">一个经典现象</p>
<p class="st-headline">只有一个节点，<span class="st-grad">永远发不完</span>。</p>
<p class="st-lead">总线上没有别人，就没人回 ACK。发送方每次都是 ACK 错误、重发，TEC 涨到 128 进入 Error Passive。按规定，被动状态下的 ACK 错误不再加 TEC，所以它<b>不会 Bus Off，而是停在 Error Passive 一直重发</b>。单板调试时看到这个状态，先别怀疑驱动，先找第二个节点。</p>
{% endpage %}

{% page doc %}
# CAN FD：更快、更长

经典 CAN 最多 8 字节、1 Mbit/s，对现在的数据量不够用。**CAN FD**（Flexible Data-rate）做了两件事：

| | 经典 CAN | CAN FD |
| -- | -- | -- |
| 数据长度 | 0~8 字节 | 0~64 字节 |
| 波特率 | 一种 | 仲裁段一种（如 500 kbit/s），数据段可以更高（如 2~5 Mbit/s） |
| CRC | 15 位 | 17 位（≤16 字节）/ 21 位（>16 字节），还加了填充位计数 |
| 远程帧 | 有 | 没有 |

为什么能“中途变速”：仲裁需要所有节点同时看到同一位，所以必须慢；仲裁一结束，总线上只剩一个发送方，数据段就可以把位缩短。
{% endpage %}

{% page doc %}
## CAN FD 帧里多出的位

- **FDF**：在经典帧 r0 的位置，隐性表示这是 FD 帧。
- **BRS**：隐性表示数据段切换到高速。不切也可以，只用长度优势。
- **ESI**：发送方当前是否处于 Error Passive。
- **DLC**：0~8 含义不变，9~15 依次表示 12、16、20、24、32、48、64 字节。所以数据长度只能取这些值，不够要补齐。

两个调试时会碰到的坑：

- **数据段需要第二套位时序**（Linux 里的 `dbitrate`），高速时还要开**发送延迟补偿**（TDC），否则发送方读回自己的位会因为收发器延迟判成位错误。
- 只支持经典 CAN 的老节点看到 FD 帧会报错，把整条总线搅乱。FD 和经典 CAN 混用时，要么只发经典帧，要么老节点换成能容忍 FD 的型号。另外早期的 FD 实现（non-ISO）和 ISO 标准的 CRC 不兼容，两边要一致。
{% endpage %}

{% page doc %}
# Linux 下动手：SocketCAN

Linux 把 CAN 控制器做成网络接口，用 `ip` 配置，用 can-utils 收发。

```bash
# 配置并启动：500 kbit/s，采样点 80%，Bus Off 后 100 ms 自动恢复
ip link set can0 type can bitrate 500000 sample-point 0.8 restart-ms 100
ip link set can0 up

# 看实际算出来的位时序、错误状态和计数器
ip -details -statistics link show can0

# 收和发
candump -td can0                    # -td：显示两帧之间的时间差
cansend can0 123#DEADBEEF           # 标准帧，ID 0x123，4 字节
cansend can0 12345678#1122          # 8 位十六进制 ID = 扩展帧
cangen can0 -g 10                   # 每 10 ms 发一帧随机数据，用来压测
candump -e any,0:0,#FFFFFFFF        # 只看错误帧，带解析

# CAN FD：数据段 2 Mbit/s；## 后第一个字符是标志，1 = BRS
ip link set can0 type can bitrate 500000 dbitrate 2000000 fd on
cansend can0 123##1112233445566778899AABB
```

`ip -details` 输出里的 `state` 会直接告诉你是 `ERROR-ACTIVE`、`ERROR-PASSIVE` 还是 `BUS-OFF`，后面还有 `berr-counter tx 128 rx 0` 这样的计数。排查时先看这一行。
{% endpage %}

{% page doc %}
## 控制器驱动里都有什么

不管哪家的 CAN 控制器，驱动要处理的东西都差不多：

| 部分 | 要点 |
| -- | -- |
| 位时序 | 驱动只声明寄存器的取值范围（Linux 里是 `can_bittiming_const`），内核根据 `bitrate` 和时钟频率算出 BRP / TSEG1 / TSEG2 / SJW，驱动负责写进寄存器 |
| 发送 | 一个或几个发送缓冲（邮箱）。多个邮箱同时待发时，有的控制器按 ID 优先级发，有的按顺序发，这会影响帧的先后 |
| 发送回显 | SocketCAN 要求“发出去的帧确认成功后再回送给本机”，驱动在发送完成中断里调用 echo 相关接口，`candump` 才能看到自己发的帧 |
| 接收 | 接收 FIFO + 硬件过滤器（ID + 掩码）。过滤器配错是“别的帧都能收，就这个 ID 收不到”的常见原因 |
| 错误中断 | 错误警告（计数器到 96）、Error Passive、Bus Off、仲裁丢失、各类总线错误，驱动把它们转成状态变化和错误帧上报 |
| 工作模式 | 正常、**回环**（自己发自己收，不需要别的节点）、**静默**（只听不发，连 ACK 都不回，适合接到现有网络上抓包） |

回环和静默模式在 Linux 里对应 `loopback on` 和 `listen-only on`，是分段排查的好工具。
{% endpage %}

{% page doc %}
# 调试清单

| 现象 | 优先检查 |
| -- | -- |
| 发送卡住，TEC 停在 128 左右 | 总线上没有别的节点回 ACK：对方没上电、对方波特率不一致、只接了一个节点 |
| 大量错误帧，很快 Bus Off | 两边波特率或采样点不一致；控制器输入时钟和驱动以为的不一样；CAN_H / CAN_L 接反 |
| 偶发错误，线越长越严重 | 终端电阻；采样点太靠前；分支线太长；地线和屏蔽 |
| 断电量 H-L 电阻 | 约 60 Ω 正常；约 120 Ω 只接了一端；约 40 Ω 接了三个；开路是一个都没接 |
| 控制器有波形，总线上没有 | 收发器的待机 / 静默引脚电平不对；收发器没供电；引脚复用没配成 CAN |
| 某个 ID 收不到，其他正常 | 硬件过滤器；标准帧和扩展帧标志弄混 |
| 能收不能发 | 控制器处于静默模式；发送邮箱一直被占（发送完成中断没处理） |
{% endpage %}

{% page doc %}
## 分段定位

1. **回环模式**：控制器内部自发自收。不通，问题在驱动或控制器配置（时钟、中断、寄存器）。
2. **接两个节点**：一个已知正常的（比如 USB-CAN 适配器）加上被测板子，双向收发。不通，看波特率、采样点、收发器和接线。
3. **上示波器**：差分探头量 CAN_H 和 CAN_L 之间，或者分别量两根线。看一位的宽度对不对、隐性是不是约 0 V 差分、显性是不是约 2 V、边沿有没有严重振铃、ACK 槽有没有被拉低。
4. **看计数器**：`ip -details -statistics` 里的 TEC / REC 和错误计数，判断是发送侧还是接收侧的问题。
{% endpage %}

{% page doc %}
# 小结

- **显性 0 压过隐性 1**，每个节点边发边读。仲裁、ACK、错误标志都是这条规则的应用。
- **ID 是消息的优先级**，越小越优先；仲裁不破坏胜者的帧。
- 没有时钟线，靠**位时序**在同一时刻采样，靠**位填充**保证有足够的边沿来校准。
- 五种错误检测 + 错误帧保证一帧要么所有人都收到，要么所有人都作废；**TEC / REC** 让坏节点自己退场。
- **CAN FD** 在仲裁之后提速，数据加长到 64 字节。
{% endpage %}

{% page %}
<p class="st-headline">记住 <span class="st-grad">0 压过 1</span>，其他都能推出来。</p>
{% endpage %}

{% endstory %}
