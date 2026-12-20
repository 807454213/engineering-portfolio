(() => {
  'use strict';
  const esc = value => String(value??'').replace(/[&<>"']/g,c=>({
    '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
  })[c]);
  const icon=(paths,cls='')=>`<svg class="icon ${cls}" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="${paths}"/></svg>`;
  const arrow = icon('M4 12h16m-7-7 7 7-7 7');
  const out = icon('M5 19 19 5M6 5h13v13');
  const back = icon('M20 12H4m7-7-7 7 7 7');
  const pad = n=>String(n).padStart(2,'0');
  const date = (w,i)=>w.date||'阶段 '+pad(i+1);
  const projectLink = ()=>'#/work/car';
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  let paused=reduced.matches;
  function setPaused(flag) {
    paused=flag;
    document.body.classList.toggle('paused',flag);
    document.dispatchEvent(new Event('motionchange'));
  }
  const car={
    id:'car', title:'智能车',date:'第 21 届',category:'全国大学生智能汽车竞赛 · 人工智能模型组',
    descriptor:'赛道感知与岔路决策',direction:'视觉感知与行驶决策',stage:'智能车视觉与决策',
    growth:'从赛道边界和路牌识别，到循迹、避障与岔路选择。'
  };
  window.portfolio={
    author:'杨文宇',
    introduction:['我关注机器人视觉、嵌入式与系统联调。'],
    works:[car]
  };
  function report(w){
    const flow=[
      ['读取画面','共享内存'],['分割与检测','PPSeg / YOLO'],
      ['行驶决策','DriveState'],['串口控制','UART / TC264']
    ];
    return `<div class="story-head"><div class="story-text">
      <small>AR_Xcar</small>
      <h1 tabindex="-1" class="project-title" style="--letters:5">${esc(w.title)}</h1>
      <div class="metadata"><span>${esc(w.date)}${esc(w.category)}</span></div>
      <p class="problem">路牌识别结果晚到了，车该听哪一次的指令？</p>
      <p class="breakthrough">智能车驶向岔路时，上位机既要持续判断赛道边界，也要等待路牌识别结果。如果前一个路口的结果迟到，就可能干扰这一次转向。</p>
      <a class="return source-link" href="https://github.com/807454213/AR_Xcar/tree/Xcar2" target="_blank" rel="noopener noreferrer">查看团队源码 ${out}</a>
    </div>
    <ol class="signal-line" aria-label="智能车数据流">${flow.map(([label,tech],i)=>`<li><div>${label}<span>${tech}</span></div>${i<flow.length-1?arrow:''}</li>`).join('')}</ol></div>
    <div class="report">
      <section class="prose"><h2>画面与检测结果</h2><p>团队在 RK3588 上运行视觉与决策程序。PPSeg 提取赛道边界，YOLO 异步检测路牌、行人和车辆。程序结合来源帧编号与时间戳匹配结果。识别路牌文字时，按检测框从同一来源的原始画面裁图。</p></section>
      <section class="prose"><h2>迟到的指令</h2><p>每次识别路牌都有独立的会话编号。文字识别、方向判断和超时处理都要核对编号。若车辆已进入下一次识别，旧结果就不能再改变当前方向。</p></section>
      <section class="prose"><h2>从判断到控制</h2><p>程序按优先级处理避让行人、绕开车辆和岔路选择等任务。上位机把行驶决策转换成控制指令，通过 UART 发送给 TC264 下位机。</p></section>
      <section class="prose"><h2>团队成绩</h2><p>第 21 届全国大学生智能汽车竞赛人工智能模型组，参赛团队获全国总决赛一等奖，A 组第四名。</p></section>
    </div>`;
  }
  setPaused(paused);
  window.PortfolioUI={esc,pad,arrow,back,out,projectLink,date,report,setPaused,reduced,get paused(){return paused}};
})();
