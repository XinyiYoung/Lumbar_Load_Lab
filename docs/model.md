# L4/L5 静态模型

## 适用范围

成人 18–85 岁。站、坐、仰卧、俯卧的力学在矢状面求解，侧卧在冠状面求解。坐姿双腿各自具有三维几何，反馈给腰椎的是矢状面骨盆后倾与屈曲。盘腿、单脚上椅实际产生的骨盆侧倾、轴向扭转和左右局部受力差需要三维力学与个体测量。图中脚和椅面的接触用于解释姿势。调节自定义角度时，椅面和脚踏随几何示意，求解未包含从足底到骨盆的接触反力或摩擦平衡。

## 人体参数

- 18–59 岁使用 de Leva 的性别分段质量比例。老年使用 Chambers 等人按性别及 BMI 分组的 DXA 躯干、头颈、上臂和前臂质量均值。手部沿用 de Leva。各组均值放在组中心并线性插值，避免滑动年龄或体重时读数跳变：60 岁以下为 de Leva，70 岁为 65–75 岁组，80 岁及以上为 76–85 岁组；BMI ≤30 与 ＞30 两组在 BMI 27.5–32.5 之间过渡。
- 分段质量为比例乘体重。截面以上的躯干质量按 de Leva 躯干子段分性别计算：上、中躯干全部计入，下躯干（脐点至髋关节中心）计入上 1/4，得女性 0.780、男性 0.807。L4/L5 在下躯干中的位置是模型近似。各段长度和质心偏置随身高线性缩放。
- 手部质心比例以腕关节中心至第三掌骨头（约 0.047H）为基准，手持质量作用在手部质心。腕到指尖的 0.106H 只用于绘图。
- 对重力用 $g=9.80665\,\text{m}/\text{s}^2$。各外力的作用点以 L4/L5 为原点，世界坐标 $z$ 向上。

## 性别参数与精度

女性、男性参数组在以下几处不同：

1. **质量分布**：躯干、头颈、手臂和手部的质量比例，上臂、前臂、手的相对质心，以及截面以上躯干所占比例（女性下躯干占比更高）。60 岁及以上还按年龄与 BMI 过渡到 DXA 分组。
2. **等效力臂**：界面滑块给出男性基准力臂 $d_0$。Jorgensen 等（2001）的 MRI 测量显示女性腰部肌肉力臂的绝对值更小，模型取女性 $d=0.90\,d_0$，后方韧带力臂同样缩放。比例 0.90 是模型近似，个体力臂需按身高、体重和躯干尺寸回归。
3. **耐受比**：压缩力另按 Jäger（2018）的尸检回归换算为平均极限抗压强度的百分比：男性 $10.43-0.923\,A/10$ kN，女性 $7.65-0.685\,A/10$ kN，$A$ 为年龄（低于 20 岁按 20 岁计）。同样的压缩力，女性的耐受比约高三分之一。尸检强度个体差异很大（标准差约 2.5 kN），此读数只用于比较，不是损伤概率。
4. **默认体型**：男性 175 cm / 70 kg，女性 162 cm / 57 kg。切换性别时，若身高体重仍是原性别的默认值，则同时切换到新性别的默认值；用户改过身高或体重则保持不变，便于同体型比较。

给定相同身高时，两组共用骨骼长度缩放、腰椎曲线、骨盆耦合和软组织拟合参数。Hay 等（2015）发现男女腰椎前凸总量相近、差别在曲线形状，因此未加入固定的性别前凸偏角。躯干质心前后偏置随 BMI 与脂肪分布（男性腹型、女性臀股型及胸部组织）的变化尚未建模。发型及躯干外轮廓只用于区分示意图。

当前测试可以确认计算结果遵守写入模型的力与力矩平衡。它适用于比较同一体型下改变姿势、持物或支撑的情景。个人的 L4/L5 绝对受力和椎间盘内压需要实测或经验证的个体模型。三维几何、肌肉力臂、组织刚度与关节负荷分配是进一步提高精度的主要输入。界面里的力臂范围只反映这一项假设引入的变化。

## 上身自由体与支撑

质量为 $m_i$ 的各段质心水平坐标为 $x_i$。上身合重力与净外力矩为

$$
W=g\sum_i m_i,\qquad
x_G=\frac{\sum_i m_ix_i}{\sum_i m_i},\qquad
M_g=W x_G,\qquad
M_{\text{ext}}=M_g+\sum_j(z_jQ_{x,j}-x_jQ_{z,j}).
$$

截面以下的座面、脚踏和足底支撑通过下身姿态影响截面几何与被动力矩。上身自由体的外接触包括作用于前臂的桌面、作用于背部的靠背、承托头颈的枕面及其余床面。

- 桌面反力竖直向上。可用力臂时，$Q_z=\min(W,\lambda\max(M_g,0)/x_s)$。
- 靠背反力沿靠背法向。力臂 $d_b=0.178H$，大小取 $\lambda\max(-M_g,0)/d_b$。
- 卧姿的床面与头枕分开。若头颈重力为 $W_h$，两处竖直反力分别为 $\lambda(W-W_h)$、$\lambda W_h$。床面的作用线取其余上身质心的水平投影加偏移 $\Delta x$，枕头的作用线固定在基准头颈质心的水平投影。设头部有效臂长 $l=0.061H$，枕面相对高度 $\Delta h$ 通过 $\arcsin(\mathrm{clip}(\Delta h/l,-0.65,0.65))$ 改变头颈角。高度变化影响水平力臂，垂直力只通过水平力臂产生本模型中的弯矩。枕头压缩特性和受力分配采用情景边界条件，模拟未拟合枕高与实际内压之间的关系。

## 坐姿腿部到骨盆

大腿抬角 $a$ 以水平向前为零、抬高为正。膝屈角 $k$ 以腿伸直为零。左右腿还各有外展方位角 $y$ 与膝弯曲平面方向。三维大腿方向为

$$
\mathbf t=(\cos a\cos y,\ \cos a\sin y,\ \sin a).
$$

小腿方向为 $\mathbf t\cos k+\mathbf b\sin k$，$\mathbf b$ 是膝弯曲平面中垂直于 $\mathbf t$ 的单位向量。由大腿在矢状面的投影估计未代偿髋屈角 $h_i=\pi/2+\operatorname{atan2}(t_z,t_x)$。采用自愿坐姿的理想化准静态弹性模型，后倾角 $p$ 通过最小化下列能量得到。各角度在求解中统一用弧度表示，$[x]_+=\max(x,0)$。

$$
E(p)=\frac{1}{2}p^2+
\sum_{i=L,R}\left[
\frac{0.48}{2}[h_i-p-95^\circ]_+^2+
\frac{0.34}{2}[h_i-p-0.62k_i-43^\circ]_+^2
\right].
$$

第一项给骨盆提供回到基准位置的刚度。第二项是髋屈阻力。第三项表示屈髋增大、膝趋于伸直时，跨双关节软组织张力倾向增大。$0\le p\le35^\circ$，用一阶导数二分求解。权重、松弛角及上下限是公开的情景设定，文献只支持耦合方向与存在性。

默认固定上身角度。打开「让上身随骨盆后移」时，上身倾角相对基准变化 $\Delta\beta=-0.55p$。截面轴向倾角为 $\alpha=\beta+\delta-0.65p$，$\beta$ 是实际躯干倾角，$\delta$ 为界面输入的基准偏角。相对基准的额外屈曲超过 4° 时，被动组织产生反抗屈曲的等效力矩需求（此式的角度用度）。

$$
\tilde M_p=0.8\,\mathrm{N\cdot m/degree}\,[p+\Delta\beta-4^\circ]_+,\qquad
M_p=\mathrm{clip}\big(\tilde M_p,\ 0,\ \max(M_{\text{ext}},0)\big).
$$

被动组织只抵抗屈曲，且最多承担全部屈曲外力矩。外力矩朝伸展方向或小于 $\tilde M_p$ 时，实际腰椎会伸展到力矩平衡，而不是动用腹肌去对抗韧带，故截断。

## 合力、读数与验证

以两组拮抗肌等效闭合主动力矩。$d$ 为共同力臂，$T_0$ 为两组的共同收缩总量。被动力矩按 Adams、Hutton 与 Stott（1980）的屈曲抗力分配拆分：约 29% 由椎间盘自身以内部弯矩承担，不产生净轴力；其余由关节囊韧带、黄韧带和棘间/棘上韧带以拉力 $L$ 承担，等效力臂 $d_L=0.045\,\mathrm m$（女性同乘 0.90）。韧带拉力与肌肉力一样由椎间盘压力平衡。截面法向和面内剪切方向分别为 $\hat n=(\sin\alpha,\cos\alpha)$ 和 $\hat s=(\cos\alpha,-\sin\alpha)$。

$$
T=\frac{|M_{\text{ext}}-M_p|}{d}+T_0,\qquad
L=\frac{0.71\,M_p}{d_L},\qquad
\mathbf R=(T+L)\hat n+(0,W)-\sum_j\mathbf Q_j.
$$

$$
C=\mathbf R\cdot\hat n,\qquad
S=-\mathbf R\cdot\hat s.
$$

$C>0$ 表示轴向压缩，$C<0$ 表示牵拉。$S$ 表示上部对下部的有符号剪切。界面的弯转力矩始终是 $M_{\text{ext}}$。在上身角度固定时，腿姿主要改变截面朝向（剪切方向与轴向分解），并把一部分力矩从肌肉转给韧带；由于韧带拉力同样压椎间盘，压缩力只有小幅变化，变化很大的是被动组织的负担。模型尚未分解关节面、椎间盘、韧带与肌肉各自的局部应力，肌肉与韧带作用线也都取截面法向，未考虑腰段竖脊肌斜向走行对剪切力的影响。

测试验证力与力矩平衡、腿部单位向量和膝屈几何、支撑边界、枕头与床面回归、预设兼容，以及被动力矩截断、韧带拉力、手部质心位置、年龄与体重连续性和性别参数方向。人体内压实测是独立趋势参照，单位为 MPa。程序结果为静态力和力矩，缺少个体标定和损伤概率模型。

## 参考文献

- de Leva (1996), *Adjustments to Zatsiorsky–Seluyanov’s segment inertia parameters*. [DOI](https://doi.org/10.1016/0021-9290(95)00178-6)
- Chambers et al. (2010), *The effect of obesity and gender on body segment parameters in older adults*. [全文](https://pmc.ncbi.nlm.nih.gov/articles/PMC2820296/)
- McGill & Norman (1987), *Effects of an anatomically detailed erector spinae model on L4/L5 disc compression and shear*. [PubMed](https://pubmed.ncbi.nlm.nih.gov/3611135/)
- Adams, Hutton & Stott (1980), *The resistance to flexion of the lumbar intervertebral joint*. Spine 5:245–253.
- Jorgensen, Marras, Granata & Wiand (2001), *MRI-derived moment-arms of the female and male spine loading muscles*. Clin Biomech 16:182–193.
- Jäger (2018), *Extended compilation of autopsy-material measurements on lumbar ultimate compressive strength for deriving reference values in ergonomic work design: The Revised Dortmund Recommendations*. EXCLI J 17:362–385.
- Hay et al. (2015), *The lumbar lordosis in males and females, revisited*. PLoS One 10:e0133685.
- Wilke et al. (1999), *New in vivo measurements of pressures in the intervertebral disc in daily life*. [PubMed](https://pubmed.ncbi.nlm.nih.gov/10222525/)
- Yu & An (2015), *Differences in lumbar and pelvic angles and gluteal pressure in different sitting postures*. [全文](https://pmc.ncbi.nlm.nih.gov/articles/PMC4483391/)
- *Comparison of the Lumbar Flexion Angle and EMG Activity… with Cross-Legged Sitting*. [全文](https://pmc.ncbi.nlm.nih.gov/articles/PMC3885834/)
- Ren et al. (2016), *Effect of pillow height on the biomechanics of the head-neck complex*. [PubMed](https://pubmed.ncbi.nlm.nih.gov/27635354/)
- *Development and evaluation of sex-specific thoracolumbar spine finite element models to study spine biomechanics*. [PubMed](https://pubmed.ncbi.nlm.nih.gov/38157201/)
