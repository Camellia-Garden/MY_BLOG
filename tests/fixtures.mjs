export const fence=(type,code)=>'````'+type+'\n'+code+'\n````\n';
const shell=(body,script='')=>`<!doctype html><meta charset="utf-8"><style>body{font:15px/1.6 system-ui;padding:16px}label{display:block;margin:6px 0}button,select{padding:8px;border-radius:7px}canvas,svg{display:block;max-width:100%;height:auto;touch-action:none}input[type=range]{width:180px}output{font-variant-numeric:tabular-nums}</style>${body}<script>${script}</script>`;
export const sine=shell('<h3>正弦函数</h3><label>振幅 A <input id="amp" type="range" min="0.2" max="2" step="0.1" value="1"></label><label>频率 f <input id="freq" type="range" min="1" max="5" step="0.1" value="1"></label><output id="value"></output><canvas id="plot" width="640" height="220"></canvas>',`const c=document.getElementById('plot'),ctx=c.getContext('2d'),a=document.getElementById('amp'),f=document.getElementById('freq');function draw(){ctx.clearRect(0,0,640,220);ctx.strokeStyle='#87aaa8';ctx.beginPath();ctx.moveTo(0,110);ctx.lineTo(640,110);ctx.stroke();ctx.strokeStyle='#658db6';ctx.beginPath();for(let x=0;x<640;x++){const y=110-Number(a.value)*45*Math.sin(x/640*2*Math.PI*Number(f.value));x?ctx.lineTo(x,y):ctx.moveTo(x,y);}ctx.stroke();document.getElementById('value').textContent='A='+a.value+' f='+f.value;}a.oninput=f.oninput=draw;draw();`);
export const pwm=shell('<h3>PWM 占空比</h3><label>D <input id="duty" type="range" min="0" max="100" value="50"></label><output id="duty-value"></output><canvas id="pwm" width="640" height="160"></canvas>',`const canvas=document.getElementById('pwm'),ctx=canvas.getContext('2d'),slider=document.getElementById('duty');function draw(){const d=Number(slider.value)/100;document.getElementById('duty-value').textContent=slider.value+'%';ctx.clearRect(0,0,640,160);ctx.strokeStyle='#789ca2';ctx.beginPath();for(let x=0;x<640;x++){const y=(x%160)/160<d?30:130;x?ctx.lineTo(x,y):ctx.moveTo(x,y);}ctx.stroke();}slider.oninput=draw;draw();`);
export const triangle=shell('<h3>拖动三角形顶点</h3><svg id="triangle" viewBox="0 0 600 240"><polygon id="shape" fill="#b2d3e5" stroke="#648caa"/><circle data-point="0" r="13" fill="#6c879e"/><circle data-point="1" r="13" fill="#6c879e"/><circle data-point="2" r="13" fill="#6c879e"/></svg><output id="points"></output>',`const svg=document.getElementById('triangle'),p=[[100,190],[300,35],[490,190]];let active=-1;function draw(){document.getElementById('shape').setAttribute('points',p.map(v=>v.join(',')).join(' '));svg.querySelectorAll('circle').forEach((circle,i)=>{circle.setAttribute('cx',p[i][0]);circle.setAttribute('cy',p[i][1]);});document.getElementById('points').textContent=p.map(v=>v.join(',')).join(' / ');}svg.onpointerdown=e=>{if(e.target.dataset.point!==undefined){active=+e.target.dataset.point;svg.setPointerCapture(e.pointerId);e.preventDefault();}};svg.onpointermove=e=>{if(active<0)return;const rect=svg.getBoundingClientRect();p[active]=[Math.round(Math.max(14,Math.min(586,(e.clientX-rect.left)*600/rect.width))),Math.round(Math.max(14,Math.min(226,(e.clientY-rect.top)*240/rect.height)))];draw();};svg.onpointerup=svg.onpointercancel=()=>active=-1;draw();`);
export const logic=shell('<h3>数字逻辑门</h3><label><input id="a" type="checkbox"> 输入 A</label><label><input id="b" type="checkbox"> 输入 B</label><select id="gate"><option>AND</option><option>OR</option><option>XOR</option><option>NAND</option></select><p>输出：<output id="logic-result"></output></p>',`function draw(){const a=document.getElementById('a').checked,b=document.getElementById('b').checked,g=document.getElementById('gate').value;document.getElementById('logic-result').textContent=Number(g==='AND'?a&&b:g==='OR'?a||b:g==='XOR'?a!==b:!(a&&b));}document.querySelectorAll('input,select').forEach(el=>el.onchange=draw);draw();`);
export const animation=shell('<h3>自动运动动画</h3><svg viewBox="0 0 600 120"><path d="M20 60 H580" stroke="#9eb8c6"/><circle id="ball" cx="20" cy="60" r="18" fill="#9d9acb"/></svg><output id="ticks">0</output>',`let n=0;const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;function draw(t){n++;document.getElementById('ball').setAttribute('cx',String(300+260*Math.sin(t/1000)));document.getElementById('ticks').textContent=String(n);if(!reduced)requestAnimationFrame(draw);}requestAnimationFrame(draw);`);
export const safety=shell('<h3>隔离探针</h3><output id="isolation"></output>',`const r={};for(const [key,fn] of [['parentDOM',()=>parent.document.body],['topDOM',()=>top.document.body],['cookie',()=>document.cookie],['storage',()=>localStorage.getItem('blog-theme')]]){try{fn();r[key]='FAILED';}catch{r[key]='blocked';}}fetch('/api/data').then(()=>r.fetch='FAILED').catch(()=>r.fetch='blocked').finally(()=>{document.getElementById('isolation').textContent=JSON.stringify(r);});`);
export const whitespace='\tif (ready) {  \r\n\t\tconsole.log("  keep  ");\r\n\t}\r\n';
export const longCode=Array.from({length:75},(_,i)=>'\tconsole.log('+JSON.stringify('第 '+(i+1)+' 行 '+(i===40?'long text '.repeat(45):''))+');  ').join('\n')+'\n';
export const showcase=String.raw`# 内容能力综合验收

这是一篇独立的本地测试文章，所有内容均为合成示例。

## Markdown 排版

**粗体**、*斜体*、~~删除线~~ 与 [项目链接](https://example.com)。行内代码：${'`const price = "$5";`'}。

普通段落第一行
普通段落第二行（标准 Markdown 合并为同一段）。

两个空格换行。  
第二行；以及反斜杠换行。\
第三行。

- 外层项目
  - 嵌套项目
    1. 有序子项
    2. 第二项
- [x] 已完成
- [ ] 待完成

> 引用第一段
>
> 第二段包含 **强调**。
> - 引用中的列表

---

| 语言 | 用途 | 备注 |
| :--- | :---: | ---: |
| C | 嵌入式 | 保留缩进 |
| Python | 计算 | 数学与图形 |

![站内示例图片](/assets/uptime-mascot.png)

### 三级标题
#### 四级标题
##### 五级标题
###### 六级标题

## 多语言与精确复制
`+fence('c','#include <stdio.h>\nint main(void) {\n    for (int i = 0; i < 3; ++i) {\n        printf("%d\\n", i);\n    }\n    return 0;\n}')+fence('cpp','template <typename T> T square(T x) { return x * x; }')+fence('python','def matrix_sum(rows):\n    total = 0\n    for row in rows:\n        for value in row:\n            total += value\n    return total')+fence('javascript',whitespace)+fence('typescript','interface Sample { value: number; }')+fence('html','<script>window.ordinaryCodeExecuted = true;</script>\n<button onclick="alert(1)">这只是源码</button>')+fence('css','body { color: #789; }')+fence('json','{"active": true, "count": 42}')+fence('yaml','items:\n  - one\n  - two')+fence('bash','echo "$HOME"')+fence('powershell','Get-ChildItem | Select-Object Name')+fence('sql','SELECT title FROM posts WHERE visible = 1;')+fence('markdown','# Markdown 源码\n**bold** 与 \\(x\\)')+fence('assembly','mov eax, 1\nadd eax, 2')+fence('verilog','module gate(input a, b, output y);\n  assign y = a & b;\nendmodule')+fence('unknown-language','  untouched <tag>\n\t$not_math$')+fence('javascript',longCode)+String.raw`
## 公式

行内 \(E=mc^2\)、$a_1^2 + b_2^2 = c^2$，价格 $10 与 $20 不应变公式。

\[
\int_0^{\pi}\sin x\,dx = 2, \quad \lim_{x\to0}\frac{\sin x}{x}=1
\]

$$
A=\begin{pmatrix}1&2\\3&4\end{pmatrix},\quad
\begin{cases}x+y=3\\x-y=1\end{cases}
$$

错误公式局部回退：\(\invalidcommand{x}\)。后续正文应该仍可阅读。

## 文本图形
`+fence('mermaid','flowchart LR\n  A[编辑源码] --> B[隔离预览]\n  B --> C{保存？}\n  C -->|是| D[文章正文]\n  C -->|否| A')+fence('mermaid','sequenceDiagram\n  participant A as 作者\n  participant B as 编辑器\n  A->>B: 保存\n  B-->>A: 成功')+fence('mermaid','stateDiagram-v2\n  [*] --> Editing\n  Editing --> Preview\n  Preview --> Editing')+fence('mermaid','classDiagram\n  class Article {\n    +String body\n    +render()\n  }')+fence('mermaid','mindmap\n  root((内容))\n    文字\n    公式\n    交互')+fence('svg','<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 100"><rect width="600" height="100" rx="16" fill="#c6dfe6"/><text x="300" y="60" text-anchor="middle" font-size="26">静态 SVG · Camellia Garden</text></svg>')+'\n## 正弦函数\n'+fence('interactive height=380',sine)+'\n## PWM 波形\n'+fence('interactive height=340',pwm)+'\n## 三角形拖拽\n'+fence('interactive height=380',triangle)+'\n## 数字逻辑门\n'+fence('interactive height=auto',logic)+'\n## 自动动画\n'+fence('interactive height=250',animation)+'\n## 安全隔离\n'+fence('interactive height=260',safety)+String.raw`

普通 Markdown 中的 <script>window.xss = true</script> 与 <img src=x onerror="window.xss=true"> 只显示文字。

恶意链接：[点击](javascript:alert(1))。

`+fence('svg','<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 60"><script>parent.xss=true</script><foreignObject width="200" height="60"><div xmlns="http://www.w3.org/1999/xhtml" onclick="alert(1)">bad</div></foreignObject><text x="10" y="35">净化后安全文字</text></svg>')+'\n## 异常隔离（局部错误为预期）\n'+fence('interactive height=160','<script>throw new Error("预期的独立组件错误")</script>')+fence('interactive height=160','<script>while(true){}</script>')+'\n## 末尾仍然正常\n\n这里必须可以继续阅读和点击，证明异常没有破坏文章。\n';
export const oldArticle={slug:'legacy-check',title:'旧文章兼容样例',date:'2026-10-29',category:'测试',tags:[],excerpt:'不带 contentFormat 的旧结构',body:'# 原有标题\n第一行\n第二行\n\n- 项目\n\n```\n  keep me\n```',cover:'',section:'posts'};
