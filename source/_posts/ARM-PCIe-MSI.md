---
title: ARM 上的 PCIe MSI 中断：从一次内存写到 CPU 响应
tags:
  - PCIe
  - MSI
  - ARM
  - GIC
  - 中断
abbrlink: 3903606465
date: 2026-12-16 14:00:00
toc: false
description: 设备往一个约定的地址写一个约定的数，这次写就是中断。在 ARM 上，这次写要经过 GIC ITS 的翻译，才变成某个 CPU 核上的一个中断号。
---

{% story %}

{% page %}
<p class="st-eyebrow">PCIe · ARM · GIC</p>
<p class="st-headline">MSI：中断，<span class="st-grad">只是一次写</span>。</p>
<p class="st-lead">设备往一个约定的地址写一个约定的数，这次写就是中断。没有中断线，没有电平，只有一次普通的 PCIe 存储器写。</p>
{% endpage %}

{% page %}
<p class="st-eyebrow">难点在哪</p>
<p class="st-headline">难的是<span class="st-grad">写完之后</span>。</p>
<p class="st-lead">在 ARM 上，这次写要经过 GIC 的翻译，才变成某个 CPU 核上的一个中断号。下面按数据流向把这条路走一遍，最后给出排查思路。具体 CPU 型号和操作系统不重要，原理都一样。</p>
{% endpage %}

{% page %}
<p class="st-eyebrow">全景</p>
<p class="st-headline">一次写，<span class="st-grad">五个部件</span>。</p>
<p class="st-lead">设备、PCIe 控制器、GIC ITS、Redistributor、CPU 核。往下翻，跟着设备 01:00.0 发出的 EventID 3，看它怎么变成 CPU2 上的 LPI 8195。</p>
{% endpage %}

<section>
{% stepdiagram 一次 MSI 的旅程 %}
<svg viewBox="0 0 640 470" role="img" aria-label="MSI 从设备经 PCIe 控制器、GIC ITS 查表、Redistributor 到达 CPU 的过程">
  <!-- 上排：设备、RC、ITS -->
  <g class="sd-node sd-blue" data-active="2">
    <rect x="20" y="46" width="150" height="74" rx="14"/>
    <text class="sd-label" x="95" y="78" text-anchor="middle">设备（EP）</text>
    <text class="sd-sub sd-mono" x="95" y="100" text-anchor="middle">BDF 01:00.0</text>
  </g>
  <g class="sd-node sd-blue" data-active="3">
    <rect x="245" y="46" width="150" height="74" rx="14"/>
    <text class="sd-label" x="320" y="78" text-anchor="middle">PCIe 控制器</text>
    <text class="sd-sub" x="320" y="100" text-anchor="middle">RC（根复合体）</text>
  </g>
  <g class="sd-node sd-purple" data-active="4-6">
    <rect x="470" y="46" width="150" height="74" rx="14"/>
    <text class="sd-label" x="545" y="78" text-anchor="middle">GIC ITS</text>
    <text class="sd-sub sd-mono" x="545" y="100" text-anchor="middle">GITS_TRANSLATER</text>
  </g>
  <path class="sd-wire sd-blue" data-active="2" d="M170,83 H241"/>
  <path class="sd-wire sd-blue" data-active="3" d="M395,83 H466"/>

  <!-- 中间：ITS 的三张表 -->
  <rect class="sd-panel" x="20" y="148" width="600" height="156" rx="14"/>
  <text class="sd-muted" x="604" y="296" text-anchor="end">这几张表都在内存里，由 ITS 命令维护</text>
  <path class="sd-wire sd-purple" data-active="4" d="M545,120 V134 H123 V174"/>

  <g class="sd-node sd-purple" data-active="4">
    <rect x="36" y="178" width="174" height="96" rx="12"/>
    <text class="sd-label" x="123" y="199" text-anchor="middle">Device Table</text>
    <g class="sd-row"><rect x="44" y="208" width="158" height="20" rx="6"/><text class="sd-mono" x="123" y="222" text-anchor="middle">0x0008 → ITT_a</text></g>
    <g class="sd-row" data-active="4"><rect x="44" y="230" width="158" height="20" rx="6"/><text class="sd-mono" x="123" y="244" text-anchor="middle">0x0100 → ITT_b</text></g>
    <g class="sd-row"><rect x="44" y="252" width="158" height="20" rx="6"/><text class="sd-mono" x="123" y="266" text-anchor="middle">0x0200 → ITT_c</text></g>
  </g>
  <g class="sd-node sd-purple" data-active="5">
    <rect x="233" y="178" width="174" height="96" rx="12"/>
    <text class="sd-label" x="320" y="199" text-anchor="middle">ITT_b（01:00.0）</text>
    <g class="sd-row"><rect x="241" y="208" width="158" height="20" rx="6"/><text class="sd-mono" x="320" y="222" text-anchor="middle">Ev 2 → 8194, C1</text></g>
    <g class="sd-row" data-active="5"><rect x="241" y="230" width="158" height="20" rx="6"/><text class="sd-mono" x="320" y="244" text-anchor="middle">Ev 3 → 8195, C2</text></g>
    <g class="sd-row"><rect x="241" y="252" width="158" height="20" rx="6"/><text class="sd-mono" x="320" y="266" text-anchor="middle">Ev 4 → 8196, C0</text></g>
  </g>
  <g class="sd-node sd-purple" data-active="6">
    <rect x="430" y="178" width="174" height="96" rx="12"/>
    <text class="sd-label" x="517" y="199" text-anchor="middle">Collection Table</text>
    <g class="sd-row"><rect x="438" y="208" width="158" height="20" rx="6"/><text class="sd-mono" x="517" y="222" text-anchor="middle">C0 → CPU0 RD</text></g>
    <g class="sd-row"><rect x="438" y="230" width="158" height="20" rx="6"/><text class="sd-mono" x="517" y="244" text-anchor="middle">C1 → CPU1 RD</text></g>
    <g class="sd-row" data-active="6"><rect x="438" y="252" width="158" height="20" rx="6"/><text class="sd-mono" x="517" y="266" text-anchor="middle">C2 → CPU2 RD</text></g>
  </g>
  <path class="sd-wire sd-purple" data-active="5" d="M210,240 H229"/>
  <path class="sd-wire sd-purple" data-active="6" d="M407,240 H426"/>

  <!-- 下排：LPI 配置表、Redistributor、CPU -->
  <path class="sd-wire sd-green" data-active="6-7" d="M517,274 V330 H320 V362"/>
  <g class="sd-node sd-green" data-active="7">
    <rect x="20" y="366" width="166" height="90" rx="14"/>
    <text class="sd-label" x="103" y="388" text-anchor="middle">LPI 配置表</text>
    <g class="sd-row"><rect x="28" y="396" width="150" height="18" rx="6"/><text class="sd-mono" x="103" y="409" text-anchor="middle">8194 · 0xA0 · 使能</text></g>
    <g class="sd-row" data-active="7"><rect x="28" y="415" width="150" height="18" rx="6"/><text class="sd-mono" x="103" y="428" text-anchor="middle">8195 · 0xA0 · 使能</text></g>
    <g class="sd-row"><rect x="28" y="434" width="150" height="18" rx="6"/><text class="sd-mono" x="103" y="447" text-anchor="middle">8196 · 0xA0 · 关</text></g>
  </g>
  <g class="sd-node sd-green" data-active="7">
    <rect x="245" y="366" width="150" height="90" rx="14"/>
    <text class="sd-label" x="320" y="392" text-anchor="middle">Redistributor</text>
    <text class="sd-sub" x="320" y="411" text-anchor="middle">CPU2 · pending 表</text>
    <rect class="sd-bit" x="258" y="424" width="12" height="12" rx="3"/>
    <rect class="sd-bit" x="274" y="424" width="12" height="12" rx="3"/>
    <rect class="sd-bit" x="290" y="424" width="12" height="12" rx="3"/>
    <rect class="sd-bit" x="306" y="424" width="12" height="12" rx="3" data-active="7"/>
    <rect class="sd-bit" x="322" y="424" width="12" height="12" rx="3"/>
    <rect class="sd-bit" x="338" y="424" width="12" height="12" rx="3"/>
    <rect class="sd-bit" x="354" y="424" width="12" height="12" rx="3"/>
    <rect class="sd-bit" x="370" y="424" width="12" height="12" rx="3"/>
  </g>
  <g class="sd-node sd-green" data-active="8">
    <rect x="470" y="366" width="150" height="90" rx="14"/>
    <text class="sd-label" x="545" y="392" text-anchor="middle">CPU2</text>
    <text class="sd-sub sd-mono" x="545" y="411" text-anchor="middle">ICC_IAR1_EL1</text>
    <text class="sd-mono" x="545" y="438" text-anchor="middle" data-show="8">→ my_handler()</text>
  </g>
  <path class="sd-wire sd-green" data-active="7" d="M186,411 H241"/>
  <path class="sd-wire sd-green" data-active="8" d="M395,411 H466"/>

  <!-- 跑动的那次写 -->
  <g class="sd-token sd-orange" data-show="2-5" data-pos="2:95,22 3:320,22 4:545,22">
    <rect x="-80" y="-13" width="160" height="26" rx="13"/>
    <text class="sd-mono" x="0" y="4" text-anchor="middle" data-show="2">MWr · data = 3</text>
    <g data-show="3-">
      <rect class="sd-token-part" x="-80" y="-13" width="84" height="26" rx="13"/>
      <text class="sd-mono" x="-38" y="4" text-anchor="middle">Dev 0x0100</text>
      <text class="sd-mono" x="42" y="4" text-anchor="middle">Event 3</text>
    </g>
  </g>
  <g class="sd-token sd-orange" data-show="6-" data-pos="6:517,330 7:320,330 8:545,330">
    <rect x="-70" y="-13" width="140" height="26" rx="13"/>
    <text class="sd-mono" x="0" y="4" text-anchor="middle">LPI 8195 → CPU2</text>
  </g>
</svg>
<ol>
  <li>一次 MSI 要走的路：设备 → PCIe 控制器 → GIC ITS（查三张表）→ 目标 CPU 的 Redistributor → CPU 核。往下翻，跟着一次中断走一遍。</li>
  <li>设备往 Message Address 写 Message Data。地址是 ITS 的门铃寄存器 <code>GITS_TRANSLATER</code>，数据是 3。这就是一次普通的 PCIe 存储器写（MWr），和 DMA 数据走同一条路。</li>
  <li>RC 把这次写转给 ITS，同时把请求者 ID <code>01:00.0</code> 作为 <b>DeviceID</b>（0x0100）一起交过去。DeviceID 是硬件填的，设备没法伪造；写入的数据 3 就是 <b>EventID</b>。</li>
  <li>ITS 先用 DeviceID 查 <b>Device Table</b>，找到这个设备专属的中断翻译表 ITT_b。</li>
  <li>再用 EventID 查 <b>ITT</b>：Event 3 对应 <b>LPI 8195</b>，属于 Collection C2。</li>
  <li>最后查 <b>Collection Table</b>：C2 绑定的是 CPU2 的 Redistributor。翻译完成，这次写变成了“发给 CPU2 的 LPI 8195”。</li>
  <li>CPU2 的 Redistributor 在 pending 表里把 8195 置位，再查 <b>LPI 配置表</b>：已使能、优先级 0xA0，于是上报给 CPU2。如果没使能，它会一直 pending，等使能后再报，不会丢。</li>
  <li>CPU2 读 <code>ICC_IAR1_EL1</code> 得到 8195，pending 随即清掉（LPI 没有 active 态）。内核找到对应的 Linux irq，调用驱动的处理函数，最后写 <code>ICC_EOIR1_EL1</code> 结束。</li>
</ol>
{% endstepdiagram %}
</section>

{% page doc %}
# 为什么要 MSI

传统 PCI 用 INTA~INTD 四根共享的中断线，有几个老问题：

| 问题 | INTx | MSI |
| -- | -- | -- |
| 中断数量 | 每个功能最多 1 根，还要和别人共享 | MSI 最多 32 个，MSI-X 最多 2048 个 |
| 共享 | 多个设备一根线，处理函数要挨个问“是不是你” | 每个向量独占，不用轮询 |
| 顺序 | 中断走边带线，可能比 DMA 数据先到 | 中断本身是一次写，按 PCIe 保序规则排在之前的 DMA 写后面 |
| 布线 | 需要物理线和路由表 | 不需要额外的线（PCIe 本身也没有中断线，INTx 是用消息模拟的） |
{% endpage %}

{% page %}
<p class="st-eyebrow">最容易被忽略的好处</p>
<p class="st-headline">收到中断，<span class="st-grad">数据已经落地</span>。</p>
<p class="st-lead">MSI 本身是一次写，按 PCIe 保序规则排在之前的 DMA 写后面。所以<b>收到中断就可以直接读 DMA 数据</b>，不用再做一次“刷写”读来保证顺序。</p>
{% endpage %}

{% page doc %}
# 设备侧：MSI Capability

设备在配置空间的 Capability 链表里挂一个 ID = 0x05 的 MSI 结构，软件通过它告诉设备“往哪写、写什么”。

| 字段 | 含义 |
| -- | -- |
| MSI Enable | 置 1 后设备用 MSI，不再发 INTx |
| Multiple Message Capable（只读） | 设备**最多支持**的向量数，2 的幂：1、2、4…32 |
| Multiple Message Enable | 软件**实际分配**的向量数，不能超过上一项 |
| 64 bit Address Capable | 地址是否有高 32 位，决定 Data 字段在 +0x08 还是 +0x0C |
| Per-Vector Masking Capable | 可选，有的话每个向量能单独屏蔽 |
| Message Address | 设备要写的地址，即中断控制器的“门铃”寄存器 |
| Message Data | 设备要写的数 |
{% endpage %}

{% page doc %}
## 三个要点

- **多个向量共用一个地址和一个数据基值**。分配了 2^N 个向量时，设备把向量号填进 Data 的低 N 位。所以 Data 基值必须按 2^N 对齐，否则不同向量会撞号。
- **发 MSI 就是做一次 DMA 写**，所以 Command 寄存器的 Bus Master Enable 必须打开，否则 MSI 根本发不出来。这是最常见的“MSI 不来”的原因之一。
- **MSI 没有应答**。协议上 CPU 处理完不需要通知设备，设备想发下一个就直接发。
{% endpage %}

{% page doc %}
## MSI-X

MSI-X 是 MSI 的加强版：向量表放在某个 BAR 指向的内存里，**每个向量有自己独立的地址、数据和屏蔽位**，最多 2048 个。它不要求向量数是 2 的幂，也不要求数据对齐，还能把不同向量送到不同的 CPU。网卡、NVMe 这类多队列设备基本都用 MSI-X。

除了“地址/数据从哪来”不同，MSI-X 在下游的路径和 MSI 完全一样。
{% endpage %}

{% page %}
<p class="st-eyebrow">中断控制器侧</p>
<p class="st-headline">ARM 靠 <span class="st-grad">GIC</span> 接住这次写。</p>
<p class="st-lead">x86 的 MSI 地址是固定的 0xFEEx_xxxx 区间，数据里直接编码了中断向量和目标 CPU。ARM 不一样，常见有两种方案：GICv2m 和 GICv3 ITS。</p>
{% endpage %}

{% page doc %}
# 中断控制器侧：ARM 怎么接住这次写

## GICv2m：简单映射到 SPI

GICv2 本身不懂消息中断，GICv2m 是给它加的一个小扩展：提供一个门铃寄存器 `MSI_SETSPI_NS`，**写进去的数就是 SPI 中断号**，然后按普通 SPI 走。

- 优点：简单，没有表要建。
- 缺点：SPI 数量有限，而且设备写的数就是中断号，设备能“随便触发”任何一个 SPI，没有隔离。
{% endpage %}

{% page doc %}
## GICv3 ITS：带翻译的消息中断

GICv3 为消息中断专门定义了一类中断，叫 **LPI**（Locality-specific Peripheral Interrupt），中断号从 8192 开始，数量可以很大。把 MSI 翻译成 LPI 的部件叫 **ITS**（Interrupt Translation Service）。

ITS 对外只有一个写入口 `GITS_TRANSLATER`，所有设备的 MSI 都写到这里。ITS 收到一次写时手里有两样东西：

| 输入 | 来源 |
| -- | -- |
| **DeviceID** | 写请求是谁发的。PCIe 上就是请求者 ID（Bus/Dev/Func，16 位），由 RC 通过边带信号传给 ITS，中间可能按平台的映射规则（设备树 `msi-map` 或 ACPI IORT）做一次换算 |
| **EventID** | 写入的数据，也就是 Message Data |
{% endpage %}

{% page %}
<p class="st-eyebrow">ITS 比 GICv2m 多出来的东西</p>
<p class="st-headline">身份，<span class="st-grad">由硬件盖章</span>。</p>
<p class="st-lead">DeviceID 是硬件填的，设备伪造不了。所以每个设备<b>只能触发分配给自己的中断</b>，这是 ITS 多出来的隔离能力，也是虚拟化直通设备的基础。</p>
{% endpage %}

{% page doc %}
## ITS 的几张表

ITS 用几张放在内存里的表完成翻译：

```text
DeviceID ──Device Table──▶ 这个设备的 ITT（中断翻译表）
EventID  ──ITT──────────▶ LPI 号 + Collection
Collection ──Collection Table──▶ 目标 Redistributor（哪个 CPU 核）
```

| 表 | 作用 |
| -- | -- |
| Device Table | DeviceID → 该设备的 ITT 地址 |
| ITT | 每个设备一张，EventID → LPI 号 + Collection |
| Collection Table | Collection → 目标 CPU 的 Redistributor |
| LPI 配置表 | 所有 CPU 共享，每个 LPI 一个字节：优先级 + 使能位 |
| LPI pending 表 | 每个 Redistributor 一张，记录哪些 LPI 在等待处理 |
{% endpage %}

{% page doc %}
## ITS 命令

软件不直接改前三张表，而是往 ITS 的**命令队列**里发命令，ITS 自己去维护：

| 命令 | 作用 |
| -- | -- |
| `MAPD` | 给某个 DeviceID 绑定一张 ITT |
| `MAPC` | 把某个 Collection 绑到某个 CPU |
| `MAPTI` | 在 ITT 里建一条映射：EventID → LPI + Collection |
| `MOVI` | 改某个中断的目标 Collection，即修改 CPU 亲和性 |
| `INV` / `INVALL` | 让 ITS 重新读 LPI 配置表（改了使能、优先级后要发） |
| `SYNC` | 等前面的命令全部生效 |
{% endpage %}

{% page doc %}
## 翻译之后

翻译成功后，ITS 在目标 Redistributor 的 pending 表里把这个 LPI 置位。Redistributor 再看配置表：使能了就按优先级上报给 CPU；没使能就**一直保持 pending**，等使能后再报。所以屏蔽期间来的 MSI 不会丢，但同一个 LPI 来多次也只记一次。

LPI 还有两个和普通中断不同的特点：它没有 active 状态，CPU 一应答 pending 就清掉，相当于边沿触发；它只能是 Group 1 非安全中断，供操作系统使用。
{% endpage %}

{% page doc %}
# 软件侧：一次 MSI 是怎么配好的

以 Linux 为例，驱动通常只写两行：

```c
nvec = pci_alloc_irq_vectors(pdev, 1, 8, PCI_IRQ_MSIX | PCI_IRQ_MSI);
request_irq(pci_irq_vector(pdev, 0), my_handler, 0, "mydev", priv);
```

背后是一条分层的 irq domain 链：**PCI-MSI → ITS → GICv3**，每一层负责自己那一段：

1. **算 DeviceID**：根据设备的 BDF 和 `msi-map` / IORT 算出 ITS 看到的 DeviceID。
2. **建设备**：为这个 DeviceID 分配 ITT，发 `MAPD`。
3. **分配中断号**：从 LPI 号池里拿一段号，每个向量一个 EventID。
4. **建映射**：对每个向量发 `MAPTI`，把 EventID 映射到 LPI 和目标 CPU。
5. **生成消息**：地址 = `GITS_TRANSLATER` 的物理地址，数据 = EventID。
6. **写回设备**：把地址和数据写进设备的 MSI / MSI-X 结构，打开 MSI Enable。
7. **使能**：`request_irq` 时把 LPI 配置表里对应的使能位置 1，并发 `INV`。
{% endpage %}

{% page doc %}
## 中断来了以后

路径反过来：CPU 读 `ICC_IAR1_EL1` 拿到 LPI 号，GIC 驱动在 domain 里查出对应的 Linux irq，调用驱动的处理函数，最后写 `ICC_EOIR1_EL1` 结束。

其他操作系统或裸机的流程也是这几步，只是封装不同：有的 BSP 只给一个“分配 LPI”的接口，建表、发命令都在里面完成；有的系统中断号空间有限，需要自己规划 LPI 号和设备的对应关系。
{% endpage %}

{% page %}
<p class="st-eyebrow">万变不离其宗</p>
<p class="st-headline">设备要知道<span class="st-grad">往哪写、写什么</span>。</p>
<p class="st-lead">ITS 要知道这次写该翻译成什么。软件要做的，就是把这两头都配好。</p>
{% endpage %}

{% page doc %}
# 排查思路

MSI 出问题时，沿着数据流从头往后查最快。

| 现象 | 优先检查 |
| -- | -- |
| 一个中断都不来 | Bus Master 是否打开；MSI Enable 是否置位；Message Address 是否是 ITS 门铃地址 |
| 第 0 个向量正常，其他向量不来 | 分配的向量数是否超过设备支持的数量；Data 基值是否按向量数对齐 |
| 中断计数不涨，但设备确实发了 | LPI 是否使能（使能后是否发了 `INV`）；DeviceID 映射是否和硬件一致 |
| 来过一次后再也不来 | 设备是否在等驱动“确认”：有些设备（尤其是 FPGA 自定义逻辑）要求读某个寄存器才放行下一个中断，这不是 MSI 协议的要求，而是设备自己的设计 |
| 偶发丢中断 | 同一个 LPI 在处理完之前又来了一次，两次被合并成一次；处理函数要做到一次中断处理完所有待办事项 |
{% endpage %}

{% page doc %}
## 分段定位

一个实用的分段方法：**让设备发一个测试 MSI**（很多设备或 FPGA 逻辑都留了软件触发的接口）。能收到，说明 PCIe → ITS → CPU 这条路是通的，问题在设备内部的中断源；收不到，再往中断控制器和软件配置上查。

Linux 下常用的观察手段：

```bash
lspci -vv -s 01:00.0      # 看 MSI: Enable+ Count=4/8，以及 Address / Data
cat /proc/interrupts      # ITS-PCI-MSI / ITS-PCI-MSIX 行，看计数和落在哪个 CPU
```
{% endpage %}

{% page doc %}
# 小结

- MSI 的本质是**设备发起的一次存储器写**，地址是中断控制器的门铃，数据标识是哪个中断。
- 在 ARM GICv3 上，ITS 用 **(DeviceID, EventID)** 查表，翻译成 **LPI 号和目标 CPU**；DeviceID 由硬件给出，保证了设备之间的隔离。
- 软件要做的就是两件事：**在 ITS 里建好映射**，**把门铃地址和数据告诉设备**。
{% endpage %}

{% page %}
<p class="st-headline">记住这条链路，<span class="st-grad">问题都能按段定位</span>。</p>
{% endpage %}

{% endstory %}
