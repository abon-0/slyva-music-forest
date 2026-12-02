/* The practice melody and the two-hand keyboard are independent of camera and audio I/O. */
const StudioMusic = (() => {
  const keys = [60,62,64,65,67,69,71,72];
  const practiceRange = {top:.24,bottom:.76};
  const opening = [[1,1,5,5],[6,6,[5,2]],[4,4,3,3],[2,2,[1,2]]];
  const middle = [[5,5,4,4],[3,3,[2,2]],[5,5,4,4],[3,3,[2,2]]];
  const jasmineOpening = [[[3,.5],[3,.5],5],[[6,.5],[8,.5],[8,.5],[6,.5]],[[5,.5],[5,.5],6],[5,0]];
  const songs = {
    twinkle: {name:"小星星",lines:[opening,middle,opening]},
    ode: {name:"欢乐颂（主题选段）",lines:[
      [[3,3,4,5],[5,4,3,2],[1,1,2,3],[[3,1.5],[2,.5],[2,2]]],
      [[3,3,4,5],[5,4,3,2],[1,1,2,3],[[2,1.5],[1,.5],[1,2]]]
    ]},
    lamb: {name:"玛丽有只小羊羔",lines:[
      [[3,2,1,2],[3,3,[3,2]],[2,2,[2,2]],[3,5,[5,2]]],
      [[3,2,1,2],[3,3,3,3],[2,2,3,2],[[1,4]]]
    ]},
    jasmine: {name:"茉莉花（江苏民歌）",meter:"2/4",beat:.61,adaptation:"主题选段",lines:[
      jasmineOpening,
      jasmineOpening,
      [[5,5],[[5,.5],[3,.5],5],[6,6],[[5,2]]]
    ]},
    yangguan: {name:"阳关三叠（古琴曲）",meter:"2/4",beat:.81,adaptation:"开头移调简化",lines:[
      [[[1,.75],[2,.25],[4,.5],[5,.5]],[5,[2,.75],[4,.25]]],
      [[[6,.75],[5,.25],[4,.5],[5,.5]],[[5,2]]]
    ]}
  };
  const pitch = midi => keys.indexOf(midi)/(keys.length-1);
  const readNote = entry => Array.isArray(entry) ? entry : [entry,1];
  const scoreInfo = song => ["1 = C",song.meter || "4/4",song.adaptation,"括号内为拍数，其余为一拍"].filter(Boolean).join(" · ");
  const score = song => song.lines.map(line => line.map(bar => bar.map(entry => {
    const [degree,beats] = readNote(entry);
    return (degree === 8 ? "1̇" : String(degree))+(beats === 1 ? "" : "("+beats+")");
  }).join(" ")).join("  |  "));
  const timeline = song => song.lines.flat(2).map(entry => {
    const [degree,beats] = readNote(entry);
    return {midi:degree ? keys[degree-1] : null,beats};
  });
  const notes = song => timeline(song).filter(({midi}) => midi !== null);

  function demo(song,preset) {
    const beat = song.beat ?? .54;
    const frames = [];
    let t = 0;
    timeline(song).forEach(({midi,beats}, index) => {
      const length = beats*beat;
      if (midi !== null) {
        const position = pitch(midi);
        const tone = index % 4 === 0 ? .67 : .57;
        frames.push({t,pitch:position,tone,midi,gate:true});
        frames.push({t:t+length-Math.min(.092,length*.23),pitch:position,tone,midi,gate:false});
      }
      t += length;
    });
    return {frames,preset,duration:t+.15};
  }

  const fingers = [[5,6,7,8],[9,10,11,12],[13,14,15,16],[17,18,19,20]];
  const displacement = (a,b) => [a.x-b.x,a.y-b.y,(a.z ?? 0)-(b.z ?? 0)];
  const length = v => Math.hypot(...v);
  function jointAlignment(a,vertex,b) {
    const before = displacement(a,vertex);
    const after = displacement(vertex,b);
    const total = length(before)*length(after);
    const dot = before[0]*after[0]+before[1]*after[1]+before[2]*after[2];
    return total > 0 ? dot/total : -1;
  }
  function straight(a,vertex,b,threshold) {
    return jointAlignment(a,vertex,b) > threshold;
  }

  function handGeometry(points,world,aspect) {
    return world?.length === 21 ? world : points.map(p => ({x:p.x*aspect,y:p.y,z:(p.z ?? 0)*aspect}));
  }

  function littleFingerFeatures(hand) {
    const distance = (a,b) => length(displacement(hand[a],hand[b]));
    const segments = distance(17,18)+distance(18,19)+distance(19,20);
    if (!(segments > distance(0,9)*.16 && segments > 0)) return null;
    return [
      distance(17,20)/segments,
      (distance(0,20)-distance(0,17))/segments,
      .25*jointAlignment(hand[17],hand[18],hand[19]),
      .25*jointAlignment(hand[18],hand[19],hand[20]),
    ];
  }

  function fingerProfile(three,four) {
    if (![three,four].every(pose => Array.isArray(pose) && pose.length === 4 && pose.every(Number.isFinite))) return null;
    const difference = four.map((value,i) => value-three[i]);
    const spread = difference.reduce((sum,value) => sum+value*value,0);
    return Number.isFinite(spread) && spread >= .075**2 ? {three,four,difference,spread} : null;
  }

  function closedFist(points,world,aspect,triggerHand = false) {
    const hand = handGeometry(points,world,aspect);
    const distance = (a,b) => length(displacement(hand[a],hand[b]));
    const palm = distance(0,9);
    if (!(palm > 0) || distance(4,9) > palm*.85) return false;
    if (triggerHand) {
      if (distance(0,8) >= distance(0,5)-palm*.025) return false;
      // Thumb and index can touch beside the palm even when their joints curl inward.
      if (distance(4,8) <= palm*.26 && Math.min(distance(4,9),distance(8,9)) > palm*.46) return false;
    }
    return fingers.every(([base,first,last,tip]) =>
      distance(base,first) > palm*.10 &&
      !straight(hand[base],hand[first],hand[last],.62) &&
      distance(base,tip) < palm*.61 &&
      distance(0,tip) < distance(0,base)+palm*.18
    );
  }

  function fingerCount(points,world,aspect,extended,observed,profile) {
    const hand = handGeometry(points,world,aspect);
    const distance = (a,b) => length(displacement(hand[a],hand[b]));
    const palm = distance(0,9);
    if (!(palm > 0)) {
      observed?.fill(false);
      return 0;
    }
    const count = fingers.filter(([base,first,last,tip],index) => {
      const reach = distance(base,tip);
      const segments = distance(base,first)+distance(first,last)+distance(last,tip);
      const advance = distance(0,tip)-distance(0,base);
      if (!extended) return reach >= palm*.28 && reach >= segments*.76 && advance >= palm*.14;
      // Scale by the individual finger so a short pinky can count when it straightens.
      const wasExtended = extended[index];
      const tipUncurled = index !== 3 || straight(hand[first],hand[last],hand[tip],wasExtended ? -.14 : .08);
      observed[index] = tipUncurled && segments >= palm*.16 &&
        reach >= segments*(wasExtended ? .70 : .78) &&
        advance >= segments*(wasExtended ? .30 : .42) &&
        straight(hand[base],hand[first],hand[last],wasExtended ? .15 : .36);
      return observed[index];
    }).length;
    if (!profile || !observed.slice(0,3).every(Boolean)) return count;
    const features = littleFingerFeatures(hand);
    if (!features) return count;
    const projection = features.reduce((sum,value,i) => sum+(value-profile.three[i])*profile.difference[i],0);
    observed[3] = projection / profile.spread >= (extended[3] ? .37 : .63);
    return observed[3] ? 4 : 3;
  }

  function pinchMeasurement(points,world,aspect) {
    const distance = (i,j) => Math.hypot((points[i].x-points[j].x)*aspect,points[i].y-points[j].y);
    const projected = distance(4,8)/Math.max(.018,distance(0,9));
    let spatial = projected;
    // A tilted palm foreshortens the on-screen reference length.
    if (world?.length === 21 && projected < .55) {
      const palm = length(displacement(world[0],world[9]));
      if (palm > 0) spatial = length(displacement(world[4],world[8]))/palm;
    }
    return {
      ratio:Math.min(projected,spatial+.04),
      clearContact:projected <= .30 && spatial <= .26,
    };
  }

  function palmState(points,world,aspect) {
    if (!points) return "unknown";
    if (closedFist(points,world,aspect)) return "fist";
    return fingerCount(points,world,aspect) >= 3 ? "open" : "unknown";
  }

  function fingering() {
    const lostHandGrace = .22;
    const pinchSampleGap = .115;
    const pitchDropoutGrace = .14;
    const palmStrikeWindow = .46;
    const pinchStrikeWindow = .14;
    const pitchFingers = [false,false,false,false];
    const observedFingers = [false,false,false,false];
    let profile = null;
    let pitchProfile = null;
    let bank, candidateBank, candidate, selected, frames, armed, held, pinchDeadline, tightest, widest, pinchFrames, releaseFrames;
    let lastPair;
    function reset() {
      pitchFingers.fill(false);
      bank = null;
      candidateBank = null;
      candidate = null;
      selected = null;
      frames = 0;
      armed = false;
      held = null;
      pinchDeadline = -Infinity;
      tightest = null;
      widest = 0;
      pinchFrames = 0;
      releaseFrames = 0;
      lastPair = -Infinity;
    }
    reset();
    return {
      reset,
      setPinchProfile(value) {
        profile = value;
        reset();
      },
      setFingerProfile(value) {
        pitchProfile = value;
        reset();
      },
      interruptGesture() {
        pinchFrames = 0;
        releaseFrames = 0;
      },
      update(left,right,rightWorld,aspect,now,heightNote,palm,leftWorld) {
        const gap = now-lastPair;
        if (!left || !right) {
          if (gap > lostHandGrace) reset();
          else if (palm !== undefined || gap > pinchSampleGap) {
            pinchFrames = 0;
            releaseFrames = 0;
            if (!right) frames = 0;
          }
          if (gap > pitchDropoutGrace) {
            selected = null;
            frames = 0;
          }
          return {bank,selected:held !== null && gap <= pitchDropoutGrace ? held : selected,held,armed:false};
        }
        if (palm === undefined) {
          if (gap > lostHandGrace) reset();
          else if (gap > pinchSampleGap) pinchFrames = releaseFrames = 0;
        }
        lastPair = now;
        const pinch = palm === undefined ? pinchMeasurement(left,leftWorld,aspect) : null;
        const closeAt = profile ? profile.closeAt : .38;
        const travel = profile ? profile.travel : .06;
        const closing = pinch && armed && pinch.ratio <= Math.min(closeAt,widest-travel);
        const holdPitch = closing || (pinch && !armed && tightest !== null);
        if (!holdPitch || selected === null) {
          const y = left[9].y;
          const nextBank = heightNote !== undefined ? null : y < .47 ? 1 : y > .57 ? 0 : bank ?? (y < .52 ? 1 : 0);
          let midi = heightNote;
          if (heightNote === undefined) {
            const count = fingerCount(right,rightWorld,aspect,pitchFingers,observedFingers,pitchProfile);
            midi = count ? keys[nextBank*4+count-1] : null;
          }
          if (midi === candidate && nextBank === candidateBank) frames++;
          else {
            candidate = midi;
            candidateBank = nextBank;
            frames = 1;
          }
          const changesFingerCount = heightNote === undefined && selected !== null &&
            (midi === null || keys.indexOf(midi)%4 !== keys.indexOf(selected)%4);
          const requiredFrames = changesFingerCount ? 3 : 2;
          if (frames >= requiredFrames) {
            // Only confirmed finger counts can seed the next frame's hysteresis.
            if (heightNote === undefined) {
              for (let i = 0; i < pitchFingers.length; i++) pitchFingers[i] = observedFingers[i];
            }
            bank = nextBank;
            selected = candidate;
          }
        } else {
          frames = 0;
        }
        if (palm !== undefined) {
          if (palm === "fist") {
            held = null;
            pinchDeadline = -Infinity;
            releaseFrames = 0;
            pinchFrames++;
            if (pinchFrames >= 2) armed = true;
          } else {
            pinchFrames = 0;
            releaseFrames = palm === "open" ? releaseFrames+1 : 0;
            if (armed && releaseFrames >= 2) {
              pinchDeadline = now + palmStrikeWindow;
              armed = false;
            }
            if (palm !== "open") pinchDeadline = -Infinity;
            if (selected !== null && now <= pinchDeadline) {
              held = selected;
              pinchDeadline = -Infinity;
            }
          }
          return {bank,selected,held,armed,waiting:now <= pinchDeadline};
        }
        const {ratio,clearContact} = pinch;
        if (armed) {
          widest = Math.max(widest,ratio);
          const closing = widest-ratio;
          pinchFrames = ratio <= Math.min(closeAt,widest-travel) ? pinchFrames+1 : 0;
          // A clear contact can occupy only one inference frame during a quick tap.
          const decisive = profile ? ratio <= profile.contact && closing >= profile.travel*2 :
            clearContact && ratio <= .22 && closing >= .12;
          if (pinchFrames >= 2 || decisive) {
            pinchDeadline = now + pinchStrikeWindow;
            tightest = ratio;
            armed = false;
            releaseFrames = 0;
          }
        } else {
          // A deliberate partial release can re-arm the same note.
          // Compare against the tightest point of this pinch, with a gap to reject jitter.
          if (tightest !== null) tightest = Math.min(tightest,ratio);
          const releaseAt = profile ? profile.openAt : tightest === null ? .32 : Math.max(.18,tightest+.075);
          const clearlyReopened = tightest !== null && ratio >= releaseAt &&
            ratio-tightest >= (profile ? profile.travel*2.5 : .14);
          releaseFrames = ratio >= releaseAt ? releaseFrames+1 : 0;
          if (releaseFrames) pinchDeadline = -Infinity;
          if (releaseFrames >= 2 || clearlyReopened) {
            armed = true;
            widest = ratio;
            held = null;
            pinchDeadline = -Infinity;
            pinchFrames = 0;
          }
        }
        if (selected !== null && now <= pinchDeadline) {
          held = selected;
          pinchDeadline = -Infinity;
        }
        return {bank,selected:held ?? selected,held,armed,waiting:now <= pinchDeadline};
      }
    };
  }

  const tutorial = [
    "热身：左手在分界线下，张开拇指和食指。右手依次伸 1、2、3、4 指，每次等对应琴键亮起，再捏一下左手，弹出 C、D、E、F。",
    "跳音：先松开左手，保持右手一指，把左手抬到分界线上方，再捏一下。音符从 C 直接跳到 G。右手改为两指选 A。",
    "重复音：保持右手不动，左手每次松开到舞台显示「左手就绪」，再捏一下。先练《小星星》的 C、C、G、G、A、A、G。",
    "合起来：先听「示范」，再打开「跟练」。跟练只核对音高，可以放慢换手；括号内的拍数用来控制捏住的时长。"
  ];
  function guideText() {
    return ["双手编曲台 · 简谱与教程","0 表示休止，1̇ 表示高音 C。",...Object.values(songs).map(song => [song.name,scoreInfo(song),...score(song)].join("\r\n")),"摄像头默认使用手指选音。右手伸 1–4 指选音，不计拇指。左手低位选 C4 D4 E4 F4，高位选 G4 A4 B4 C5；捏合左手拇指和食指发音。跟练和自由弹奏都用同一套指法。","也可切换到「升降选音」，移动右手选音，左手捏合发音。",...tutorial].join("\r\n\r\n");
  }

  function pinchProfile(open,closed) {
    const span = open-closed;
    if (!Number.isFinite(span) || closed < 0 || span < .09) return null;
    return {
      contact:closed+Math.min(.06,span*.16),
      closeAt:closed+Math.min(.12,span*.32),
      openAt:closed+Math.min(.36,span*.68),
      travel:Math.min(.07,span*.24),
    };
  }
  return {
    keys,practiceRange,songs,score,scoreInfo,notes,pitch,demo,closedFist,palmState,fingering,pinchMeasurement,pinchProfile,
    fingerProfile,fingerFeatures:(points,world,aspect) => littleFingerFeatures(handGeometry(points,world,aspect)),
    tutorial,guideText,
  };
})();

