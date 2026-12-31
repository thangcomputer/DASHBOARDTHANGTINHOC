import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Image, Modal, Pressable, StatusBar, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';
import { MobileLmsPlayerChrome, type VideoCheckpointPin } from '../components/dailyPractice/MobileLmsPlayerChrome';
import { brandScale, typography } from '../theme/tokens';
import { getMobileApiBaseUrl } from '../services/apiClient';
import { noteStudyMediaProgress } from '../services/studyActivity';
import { isDirectVideoUrl, vimeoIdFromUrl, youtubeIdFromUrl } from '../utils/videoSource';
import { readLmsMuted, readLmsVolume, writeLmsMuted, writeLmsVolume } from '../utils/lmsPlayerPrefs';
import { orderYouTubeQualities } from '../utils/youtubeQuality';
import type { VideoPlayerApi, VideoPlayerProgress } from './VideoPlayerFrame';
import { YT_BRANDED_PLAYER_VARS, YT_IFRAME_CROP } from '../../../shared/dailyPractice/lmsBrandedVideoPlayer.mjs';

type PlayerMessage =
  | ({ type: 'progress'; eligible?: boolean; playbackQuality?: string } & VideoPlayerProgress)
  | { type: 'qualities'; levels: string[]; current?: string }
  | { type: 'error'; message: string }
  | { type: 'anti_seek' };

function escapedScriptValue(value: string) {
  return JSON.stringify(value).replace(/</g, '\\u003c');
}

function isPublicHttpsOrigin(urlOrigin: string) {
  try {
    const parsed = new URL(urlOrigin);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    return host !== 'localhost'
      && host !== '127.0.0.1'
      && host !== '::1'
      && !/^192\.168\.\d{1,3}\.\d{1,3}$/.test(host)
      && !/^10\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(host)
      && !/^172\.(1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3}$/.test(host);
  } catch {
    return false;
  }
}

const VIDEO_WATCH_GUARD_SOURCE = `
function createVideoWatchGuard(toleranceSeconds, initialWatchedSeconds, initialMaxPosition) {
  var maxPosition = Math.max(0, Number(initialMaxPosition) || 0);
  var watchedSeconds = Math.max(0, Number(initialWatchedSeconds) || 0);
  var previousPosition = maxPosition;

  return {
    tick: function(time, duration, playing, antiSeekEnabled, completed) {
      var position = Math.max(0, Number(time) || 0);
      var total = Math.max(0, Number(duration) || 0);
      if (completed) {
        previousPosition = position;
        return {
          seekTo: null,
          watchedSeconds: watchedSeconds,
          maxPosition: maxPosition,
          eligible: total > 0 && watchedSeconds / total >= 0.7
        };
      }

      if (antiSeekEnabled && position > maxPosition + toleranceSeconds) {
        previousPosition = maxPosition;
        return { seekTo: maxPosition, watchedSeconds: watchedSeconds, maxPosition: maxPosition, eligible: false };
      }

      var elapsed = position - previousPosition;
      if (playing && elapsed > 0 && elapsed <= 2) watchedSeconds += elapsed;
      maxPosition = Math.max(maxPosition, position);
      previousPosition = position;

      return {
        seekTo: null,
        watchedSeconds: watchedSeconds,
        maxPosition: maxPosition,
        eligible: total > 0 && watchedSeconds / total >= 0.7
      };
    },
    allowPosition: function(target) {
      var safe = Math.max(0, Number(target) || 0);
      maxPosition = Math.max(maxPosition, safe);
      previousPosition = Math.max(previousPosition, safe);
      return maxPosition;
    },
    getMaxPosition: function() {
      return maxPosition;
    },
    getWatchedSeconds: function() {
      return watchedSeconds;
    }
  };
}
`;

function createPlayerHtml({
  videoUrl,
  embeddedUrl,
  title,
  lessonId,
  antiSeekEnabled,
  done,
  origin,
  brandedChrome,
  initialVolume,
  initialMuted,
  chromeBg,
  initialAtSec = 0,
  autoplayOnLoad = true,
}: {
  videoUrl: string;
  embeddedUrl: string;
  title: string;
  lessonId: string;
  antiSeekEnabled: boolean;
  done: boolean;
  origin: string;
  brandedChrome: boolean;
  initialVolume: number;
  initialMuted: boolean;
  chromeBg: string;
  initialAtSec?: number;
  autoplayOnLoad?: boolean;
}) {
  const isDirectVideo = isDirectVideoUrl(videoUrl);
  const youtubeId = youtubeIdFromUrl(videoUrl);
  const vimeoId = vimeoIdFromUrl(videoUrl);
  const encoded = {
    videoUrl: escapedScriptValue(videoUrl),
    embeddedUrl: escapedScriptValue(embeddedUrl),
    title: escapedScriptValue(title),
    lessonId: escapedScriptValue(lessonId),
    origin: escapedScriptValue(origin),
    antiSeekEnabled: JSON.stringify(antiSeekEnabled),
    done: JSON.stringify(done),
    brandedChrome: JSON.stringify(brandedChrome),
    isDirectVideo: JSON.stringify(isDirectVideo),
    youtubeId: escapedScriptValue(youtubeId),
    vimeoId: escapedScriptValue(vimeoId),
    initialVolume: JSON.stringify(Math.max(0, Math.min(100, Math.round(initialVolume)))),
    initialMuted: JSON.stringify(Boolean(initialMuted)),
    ytCropScale: JSON.stringify(YT_IFRAME_CROP.scale),
    ytCropSize: JSON.stringify(YT_IFRAME_CROP.sizePercent),
    ytTranslateY: JSON.stringify(YT_IFRAME_CROP.translateYPercent),
    ytVeilPx: JSON.stringify(YT_IFRAME_CROP.topVeilPx),
    ytBottomVeilH: JSON.stringify(YT_IFRAME_CROP.bottomVeilHeightPx),
    ytBottomVeilW: JSON.stringify(YT_IFRAME_CROP.bottomVeilWidthPx),
    ytPlayerBg: escapedScriptValue(chromeBg),
    ytBrandedVars: JSON.stringify(YT_BRANDED_PLAYER_VARS),
    initialResumeAt: JSON.stringify(Math.max(0, Math.floor(Number(initialAtSec) || 0))),
    autoplayOnLoad: JSON.stringify(Boolean(autoplayOnLoad)),
  };
  const topVeilBg = `linear-gradient(180deg,${chromeBg} 0%,${chromeBg} 80%,rgba(0,0,0,0) 100%)`;
  return `<!doctype html>
<html><head><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1"><meta name="referrer" content="strict-origin-when-cross-origin">
<style>
html,body{margin:0;width:100%;height:100%;overflow:hidden;background:${chromeBg}}
#player{position:relative;margin:0;width:100%;height:100%;overflow:hidden;background:${chromeBg}}
#player video{width:100%!important;height:100%!important;border:0!important;object-fit:contain}
#player iframe{border:0!important}
#yt-top-veil{position:absolute;top:0;left:0;right:0;height:${YT_IFRAME_CROP.topVeilPx}px;z-index:6;pointer-events:none;background:${topVeilBg}}
#yt-bottom-veil{position:absolute;bottom:0;right:0;width:${YT_IFRAME_CROP.bottomVeilWidthPx}px;height:${YT_IFRAME_CROP.bottomVeilHeightPx}px;z-index:6;pointer-events:none;background:${chromeBg}}
#yt-edge-top{position:absolute;top:0;left:0;right:0;height:8px;z-index:7;pointer-events:none;background:${chromeBg}}
</style>
</head><body><div id="player"><div id="yt-edge-top" style="display:none"></div><div id="yt-top-veil" style="display:none"></div><div id="yt-bottom-veil" style="display:none"></div></div><script>
(function(){
  const videoUrl=${encoded.videoUrl};
  const embeddedUrl=${encoded.embeddedUrl};
  const title=${encoded.title};
  const lessonId=${encoded.lessonId};
  const origin=${encoded.origin};
  let antiSeekEnabled=${encoded.antiSeekEnabled};
  let completed=${encoded.done};
  const brandedChrome=${encoded.brandedChrome};
  const isDirectVideo=${encoded.isDirectVideo};
  const youtubeId=${encoded.youtubeId};
  const vimeoId=${encoded.vimeoId};
  ${VIDEO_WATCH_GUARD_SOURCE}
  const watchKey='student_lms_pos_'+lessonId;
  const watchedKey='student_lms_watched_'+lessonId;
  function readStoredNumber(key){
    try{const value=Number(localStorage.getItem(key)||0);return Number.isFinite(value)&&value>0?value:0;}
    catch(error){console.error('Không thể đọc tiến độ video đã lưu.',error);return 0;}
  }
  const initialResumeAt=${encoded.initialResumeAt};
  const initialMaxPosition=Math.max(completed?0:readStoredNumber(watchKey),initialResumeAt);
  const initialWatchedSeconds=completed?0:readStoredNumber(watchedKey);
  const guard=createVideoWatchGuard(youtubeId?1.25:2,initialWatchedSeconds,initialMaxPosition);
  let pending=false;
  let retryAt=0;
  let thresholdReached=false;
  let playing=false;
  let lastSent=0;
  let lastSaved=0;
  let lastSentTime=-1;
  let lastSentPlaying=null;
  let lastSentDuration=-1;
  let pendingSeekTarget=null;
  let pendingSeekUntil=0;
  let player=null;
  let video=null;
  let frame=null;
  let currentVolume=${encoded.initialVolume};
  let currentMuted=${encoded.initialMuted};
  let appliedVolumeOnPlay=false;
  const autoplayOnLoad=${encoded.autoplayOnLoad};
  let preferredMaxOnce=false;
  let ytReady=false;
  let desiredPlay=Boolean(autoplayOnLoad);
  let pageUnloading=false;
  window.addEventListener('pagehide',function(){pageUnloading=true;});
  window.addEventListener('beforeunload',function(){pageUnloading=true;});
  function send(value){if(value&&value.type==='error'&&pageUnloading)return;if(window.ReactNativeWebView&&window.ReactNativeWebView.postMessage){window.ReactNativeWebView.postMessage(JSON.stringify(value));}}
  function readPlaybackQuality(){
    if(!player) return 'default';
    try{const q=player.getPlaybackQuality();if(q&&q!=='unknown')return String(q);}catch(_){}
    return 'default';
  }
  function disableCaptions(){
    if(!player)return;
    try{player.unloadModule&&player.unloadModule('captions');}catch(_){}
    try{player.unloadModule&&player.unloadModule('cc');}catch(_){}
    try{player.setOption&&player.setOption('captions','track',{});}catch(_){}
    try{player.setOption&&player.setOption('cc','track',{});}catch(_){}
  }
  function preferMaxQuality(){
    if(!player||preferredMaxOnce) return;
    try{
      const levels=player.getAvailableQualityLevels?player.getAvailableQualityLevels():[];
      const order=['highres','hd2160','hd1440','hd1080','hd720','large','medium','small','tiny'];
      const best=order.find(function(q){return levels.indexOf(q)>=0;});
      if(best){
        preferredMaxOnce=true;
        try{player.setPlaybackQualityRange&&player.setPlaybackQualityRange(best,best);}catch(_){}
        try{player.setPlaybackQuality&&player.setPlaybackQuality(best);}catch(_){}
      }else{
        try{player.setPlaybackQualityRange&&player.setPlaybackQualityRange('highres','highres');}catch(_){}
        try{player.setPlaybackQuality&&player.setPlaybackQuality('highres');}catch(_){}
      }
    }catch(_){}
  }
  function applyVolume(vol,muted){
    const n=Math.max(0,Math.min(100,Math.round(Number(vol)||0)));
    const isMuted=!!muted||n===0;
    currentVolume=n;
    currentMuted=isMuted;
    if(video){
      video.muted=isMuted;
      video.volume=n/100;
    }else if(player&&ytReady){
      try{
        if(isMuted){player.mute();}
        else{player.unMute();player.setVolume(n);}
      }catch(_){}
    }else if(frame&&frame.contentWindow){
      try{frame.contentWindow.postMessage(JSON.stringify({method:'setVolume',value:isMuted?0:n/100}),'https://player.vimeo.com');}catch(_){}
    }
  }
  const ytCropScale=${encoded.ytCropScale};
  const ytCropSize=${encoded.ytCropSize};
  const ytTranslateY=${encoded.ytTranslateY};
  const ytBrandedVars=${encoded.ytBrandedVars};
  var ytIframe=null;
  function ytPlayerVars(){
    var base=Object.assign({},ytBrandedVars,{
      origin:origin,
      start:Math.floor(initialMaxPosition),
      autoplay:autoplayOnLoad?1:0
    });
    if(!brandedChrome){
      return Object.assign({},base,{controls:1,disablekb:0,fs:1});
    }
    return base;
  }
  /** Đẩy thanh tiêu đề, avatar, Chia sẻ, Video khác và logo YouTube ra ngoài khung overflow:hidden mà không cắt video 16:9. */
  function applyYouTubeBrandedChrome(iframe){
    if(!iframe||!brandedChrome)return;
    ytIframe=iframe;
    iframe.style.position='absolute';
    iframe.style.left='0';
    iframe.style.top='-160px';
    iframe.style.width='100%';
    iframe.style.height='calc(100% + 320px)';
    iframe.style.transform='none';
    iframe.style.pointerEvents='none';
    iframe.style.border='0';
    ['yt-edge-top','yt-top-veil','yt-bottom-veil'].forEach(function(id){
      var el=document.getElementById(id);
      if(el)el.style.display='block';
    });
  }
  window.__applyYouTubeBrandedChrome=applyYouTubeBrandedChrome;
  window.__setPlayerChromeBg=function(bg){
    var color=String(bg||'');
    document.documentElement.style.backgroundColor=color;
    document.body.style.backgroundColor=color;
    var p=document.getElementById('player');if(p)p.style.backgroundColor=color;
    var top=document.getElementById('yt-top-veil');
    if(top)top.style.background='linear-gradient(180deg,'+color+' 0%,'+color+' 80%,rgba(0,0,0,0) 100%)';
    ['yt-bottom-veil','yt-edge-top'].forEach(function(id){var el=document.getElementById(id);if(el)el.style.backgroundColor=color;});
    if(ytIframe)applyYouTubeBrandedChrome(ytIframe);
  };
  window.addEventListener('resize',function(){
    if(ytIframe)applyYouTubeBrandedChrome(ytIframe);
  });
  window.addEventListener('orientationchange',function(){
    setTimeout(function(){if(ytIframe)applyYouTubeBrandedChrome(ytIframe);},120);
  });
  let antiSeekHudTimer=null;
  function showAntiSeekHud(){
    var el=document.getElementById('anti-seek-hud');
    if(!el){
      el=document.createElement('div');
      el.id='anti-seek-hud';
      el.style.cssText='position:fixed;inset:0;display:none;align-items:center;justify-content:center;pointer-events:none;z-index:2147483646';
      el.innerHTML='<div style="display:flex;align-items:center;background:rgba(0,0,0,0.88);padding:10px 16px;border-radius:20px;border:1.5px solid #22C55E;color:#fff;font-weight:900;font-size:13px;font-family:system-ui,sans-serif;letter-spacing:0.04em"><span style="display:inline-flex;width:22px;height:22px;margin-right:8px;border-radius:11px;background:#16A34A;align-items:center;justify-content:center;font-size:11px">!</span><span>Chống tua video</span></div>';
      document.body.appendChild(el);
    }
    el.style.display='flex';
    clearTimeout(antiSeekHudTimer);
    antiSeekHudTimer=setTimeout(function(){el.style.display='none';},2000);
  }
  window.__mobileShowAntiSeekHud=showAntiSeekHud;
  function report(time,duration,isPlaying,seek){
    if(pendingSeekTarget!==null){
      if(Date.now()<pendingSeekUntil&&time<pendingSeekTarget-0.35){
        return;
      }
      pendingSeekTarget=null;
    }
    const tick=guard.tick(time,duration,isPlaying,antiSeekEnabled,completed||thresholdReached);
    if(tick.seekTo!==null){
      seek(tick.seekTo);
      showAntiSeekHud();
      send({type:'anti_seek'});
      return;
    }
    const now=Date.now();
    if(!completed&&now-lastSaved>=1000){
      lastSaved=now;
      try{localStorage.setItem(watchKey,String(tick.maxPosition));localStorage.setItem(watchedKey,String(tick.watchedSeconds));}
      catch(error){console.error('Không thể lưu tiến độ video đã xem.',error);}
    }
    const progress={type:'progress',currentTime:time,duration:duration,watchedSeconds:tick.watchedSeconds,completed:completed,playing:isPlaying,playbackQuality:readPlaybackQuality()};
    const unchangedPaused=!isPlaying&&lastSentPlaying===false&&Math.abs(time-lastSentTime)<0.25&&duration===lastSentDuration;
    if(!unchangedPaused&&now-lastSent>=500){
      lastSent=now;
      lastSentTime=time;
      lastSentPlaying=isPlaying;
      lastSentDuration=duration;
      send(progress);
    }
    if(tick.eligible&&!completed&&!pending&&now>=retryAt){
      pending=true;
      send({type:'progress',currentTime:time,duration:duration,watchedSeconds:tick.watchedSeconds,completed:false,playing:isPlaying,eligible:true});
      retryAt=now+5000;
      setTimeout(function(){pending=false;},5000);
    }
  }
  function poll(){
    if(isDirectVideo&&video){
      report(video.currentTime,video.duration,!video.paused&&!video.ended,function(position){video.currentTime=position;});
    }else if(youtubeId&&player){
      report(player.getCurrentTime()||0,player.getDuration()||0,player.getPlayerState()===1,function(position){player.seekTo(position,true);});
    }
  }
  if(isDirectVideo){
    video=document.createElement('video');video.src=videoUrl;video.controls=!brandedChrome;video.autoplay=autoplayOnLoad;video.playsInline=true;video.setAttribute('controlsList','nodownload noplaybackrate');video.setAttribute('aria-label',title);document.getElementById('player').appendChild(video);
    video.addEventListener('loadedmetadata',function(){applyVolume(currentVolume,currentMuted);var target=(!completed||initialResumeAt>0)?initialMaxPosition:0;if(target>0)video.currentTime=Math.min(target,Math.max(0,video.duration-1));});
    video.addEventListener('play',function(){playing=true;});
    video.addEventListener('pause',function(){playing=false;});
    video.addEventListener('seeking',poll);
    video.addEventListener('seeked',poll);
  }else if(youtubeId){
    function initializePlayer(){
      const target=document.getElementById('player');
      if(!target||!window.YT||!window.YT.Player)return;
      var existing=target.querySelector('#yt-embed-host');
      if(!existing){
        existing=document.createElement('div');
        existing.id='yt-embed-host';
        existing.style.cssText='position:absolute;inset:0;overflow:hidden';
        var veil=target.querySelector('#yt-top-veil');
        if(veil) target.insertBefore(existing,veil);
        else target.appendChild(existing);
      }
      player=new window.YT.Player(existing,{videoId:youtubeId,playerVars:ytPlayerVars(),events:{
        onReady:function(event){
          ytReady=true;
          const iframe=event.target.getIframe();
          iframe.referrerPolicy='strict-origin-when-cross-origin';
          iframe.setAttribute('allow','autoplay; encrypted-media; fullscreen; picture-in-picture');
          iframe.setAttribute('playsinline','1');
          iframe.setAttribute('webkit-playsinline','1');
          if(brandedChrome){
            applyYouTubeBrandedChrome(iframe);
          }else{
            iframe.style.width='100%';
            iframe.style.height='100%';
            iframe.style.border='0';
          }
          applyVolume(currentVolume,currentMuted);
          if((!completed||initialResumeAt>0)&&initialMaxPosition>0)event.target.seekTo(initialMaxPosition,true);
          preferMaxQuality();
          disableCaptions();
          if(desiredPlay){
            try{event.target.playVideo();}catch(_){}
            setTimeout(function(){
              if(desiredPlay&&player&&player.getPlayerState){
                var st=player.getPlayerState();
                if(st!==1&&st!==3){
                  try{player.playVideo();}catch(_){}
                }
              }
            },550);
          }
          lastSent=0;
          poll();
        },
        onApiChange:function(){
          disableCaptions();
        },
        onStateChange:function(event){
          playing=event.data===window.YT.PlayerState.PLAYING;
          if(playing){
            if(!appliedVolumeOnPlay){
              appliedVolumeOnPlay=true;
              applyVolume(currentVolume,currentMuted);
            }
            preferMaxQuality();
            disableCaptions();
          }
          lastSent=0;
          poll();
          if(event.data===window.YT.PlayerState.ENDED&&!completed&&!pending){
            var dur=player.getDuration()||0;
            var watched=guard.getWatchedSeconds?guard.getWatchedSeconds():0;
            if(dur>0&&watched/dur>=0.7){
              pending=true;
              send({type:'progress',currentTime:dur,duration:dur,watchedSeconds:watched,completed:false,playing:false,eligible:true});
              retryAt=Date.now()+5000;
              setTimeout(function(){pending=false;},5000);
            }else{
              send({type:'progress',currentTime:dur,duration:dur,watchedSeconds:watched,completed:false,playing:false,eligible:false});
            }
          }
        },
        onError:function(event){if(pageUnloading)return;send({type:'error',message:Number(event&&event.data)===153?'YouTube không nhận được địa chỉ tham chiếu để phát video. Hãy cập nhật ứng dụng hoặc mở video trên YouTube.':'Không thể phát video YouTube này.'});}
      }});
    }
    window.onYouTubeIframeAPIReady=initializePlayer;
    function loadYouTubeApi(attempt){
      if(pageUnloading||player)return;
      if(window.YT&&window.YT.Player){initializePlayer();return;}
      const script=document.createElement('script');
      script.async=true;
      script.src='https://www.youtube.com/iframe_api'+(attempt>0?'?retry='+attempt:'');
      script.onerror=function(){
        if(pageUnloading||player||(window.YT&&window.YT.Player))return;
        if(script.parentNode)script.parentNode.removeChild(script);
        if(attempt<3){
          const delays=[600,1400,2500];
          setTimeout(function(){if(!pageUnloading&&!player)loadYouTubeApi(attempt+1);},delays[attempt]||2000);
          return;
        }
        send({type:'error',message:'Không tải được trình phát YouTube. Vui lòng kiểm tra kết nối mạng.'});
      };
      document.head.appendChild(script);
    }
    loadYouTubeApi(0);
  }else if(vimeoId){
    frame=document.createElement('iframe');frame.src=embeddedUrl+(embeddedUrl.indexOf('?')>=0?'&':'?')+'api=1&player_id=mobile-course-video';frame.allow='autoplay; fullscreen; picture-in-picture';frame.allowFullscreen=true;frame.title=title;document.getElementById('player').appendChild(frame);
    function subscribe(){['playProgress','play','pause'].forEach(function(event){frame.contentWindow.postMessage(JSON.stringify({method:'addEventListener',value:event}),'https://player.vimeo.com');});}
    window.addEventListener('message',function(event){
      if(event.origin!=='https://player.vimeo.com'||event.source!==frame.contentWindow)return;
      let payload=event.data;if(typeof payload==='string'){try{payload=JSON.parse(payload);}catch(_){return;}}
      if(!payload||typeof payload!=='object')return;
      if(payload.event==='ready'){
        subscribe();
        applyVolume(currentVolume,currentMuted);
        if(!completed&&initialMaxPosition>0)frame.contentWindow.postMessage(JSON.stringify({method:'setCurrentTime',value:initialMaxPosition}),'https://player.vimeo.com');
      }
      if(payload.event==='play')playing=true;
      if(payload.event==='pause')playing=false;
      if(payload.event==='playProgress'&&payload.data){
        const time=Number(payload.data.seconds)||0;const duration=Number(payload.data.duration)||0;
        report(time,duration,playing,function(position){frame.contentWindow.postMessage(JSON.stringify({method:'setCurrentTime',value:position}),'https://player.vimeo.com');});
      }
    });
    frame.addEventListener('load',subscribe);
  }else{
    send({type:'error',message:'Không nhận diện được liên kết video.'});
  }
  window.__mobileVideoState={getCurrentTime:function(){return video?video.currentTime:(player?player.getCurrentTime()||0:0);},getDuration:function(){return video?video.duration:(player?player.getDuration()||0:0);}};
  window.__mobileVideoCommands={
    play:function(){
      desiredPlay=true;
      if(video){var p=video.play();if(p&&p.catch)p.catch(function(){});}
      else if(player&&ytReady&&player.playVideo){try{player.playVideo();}catch(_){}}
      else if(frame&&frame.contentWindow){frame.contentWindow.postMessage(JSON.stringify({method:'play'}),'https://player.vimeo.com');}
    },
    pause:function(){
      desiredPlay=false;
      if(video){video.pause();}
      else if(player&&player.pauseVideo){try{player.pauseVideo();}catch(_){}}
      else if(frame&&frame.contentWindow){frame.contentWindow.postMessage(JSON.stringify({method:'pause'}),'https://player.vimeo.com');}
    },
    seekTo:function(t,allowAdvance){
      const sec=Math.max(0,Number(t)||0);
      if(allowAdvance){
        const maxPos=guard.allowPosition(sec);
        pendingSeekTarget=sec;
        pendingSeekUntil=Date.now()+2000;
        try{localStorage.setItem(watchKey,String(maxPos));}catch(_){}
      }else{
        pendingSeekTarget=null;
      }
      if(video){
        var cur=Number(video.currentTime)||0;
        var sk=video.seekable;
        var seekOk=sec<=cur;
        if(!seekOk){
          if(sk&&sk.length){
            for(var si=0;si<sk.length;si++){if(sec>=sk.start(si)&&sec<=sk.end(si)+0.05){seekOk=true;break;}}
          }else{
            seekOk=Number.isFinite(video.duration)&&video.duration>0;
          }
        }
        if(seekOk){video.currentTime=sec;}else{pendingSeekTarget=null;}
      }else if(player){
        var curYt=Number(player.getCurrentTime&&player.getCurrentTime())||0;
        var ytSec=(antiSeekEnabled&&!completed&&!allowAdvance)?Math.min(sec,Math.max(guard.getMaxPosition(),curYt)):sec;
        player.seekTo(ytSec,true);
      }else if(frame&&frame.contentWindow){
        var vmSec=(antiSeekEnabled&&!completed&&!allowAdvance)?Math.min(sec,guard.getMaxPosition()):sec;
        frame.contentWindow.postMessage(JSON.stringify({method:'setCurrentTime',value:vmSec}),'https://player.vimeo.com');
      }
    },
    setFlags:function(nextAnti,nextDone){
      antiSeekEnabled=!!nextAnti;
      completed=!!nextDone;
    },
    markCompleted:function(){
      completed=true;
      thresholdReached=true;
    },
    setVolume:function(v,m){applyVolume(v,m);},
    setQuality:function(level){
      if(!player) return;
      try{
        const q=String(level||'default');
        if(q==='default') player.setPlaybackQuality('default');
        else{try{player.setPlaybackQualityRange&&player.setPlaybackQualityRange(q,q);}catch(_){}player.setPlaybackQuality(q);}
      }catch(_){}
    },
    publishQualities:function(){
      try{
        const levels=player&&player.getAvailableQualityLevels?player.getAvailableQualityLevels():[];
        send({type:'qualities',levels:levels,current:readPlaybackQuality()});
      }catch(_){}
    }
  };
  setInterval(poll,500);
})();
</script></body></html>`;
}

type WebViewErrorEvent = {
  nativeEvent?: {
    code?: number;
    description?: string;
  };
};

type WebViewHandle = {
  injectJavaScript: (script: string) => void;
};

const NativeWebView = WebView as unknown as React.ComponentType<
  Record<string, unknown> & {
    ref?: React.Ref<WebViewHandle | null>;
    onError?: (event: WebViewErrorEvent) => void;
    onMessage?: (event: WebViewMessageEvent) => void;
  }
>;

export function VideoPlayerFrame({
  videoUrl,
  embeddedUrl,
  title,
  lessonId,
  antiSeekEnabled,
  done,
  onProgress,
  onWatched,
  playerApiRef,
  brandedChrome = true,
  appearance = 'default',
  chromeBg,
  chromeRightSlot = null,
  initialAtSec = 0,
  pausedCheckpointSec = null,
  onFullscreenChange,
  checkpoints = [],
  onSelectCheckpoint = null,
  maxCheckpointSec = null,
  checkpointGateModal = null,
}: {
  videoUrl: string;
  embeddedUrl: string;
  title: string;
  lessonId: string;
  antiSeekEnabled: boolean;
  done: boolean;
  onProgress: (progress: VideoPlayerProgress) => void;
  onWatched: () => Promise<boolean>;
  playerApiRef?: { current: VideoPlayerApi | null };
  brandedChrome?: boolean;
  /** Giống web StudentVideoPlayer appearance="window" (popup lộ trình). */
  appearance?: 'default' | 'window';
  /** Nền vùng video (popup #23262E) - veil khớp màu, không lộ viền YT. */
  chromeBg?: string;
  chromeRightSlot?: React.ReactNode;
  initialAtSec?: number;
  pausedCheckpointSec?: number | null;
  onFullscreenChange?: (fullscreen: boolean) => void;
  checkpoints?: VideoCheckpointPin[];
  onSelectCheckpoint?: ((cp: VideoCheckpointPin) => void) | null;
  maxCheckpointSec?: number | null;
  checkpointGateModal?: React.ReactNode | ((state: { isFullscreen: boolean }) => React.ReactNode);
}) {
  const surfaceBg = chromeBg || YT_IFRAME_CROP.playerBg;
  const webViewRef = useRef<WebViewHandle | null>(null);
  const [playerError, setPlayerError] = useState('');
  const [reloadNonce, setReloadNonce] = useState(0);
  const [showAntiSeekNotice, setShowAntiSeekNotice] = useState(false);
  const initialSeedSec = Math.max(0, Math.floor(Number(initialAtSec) || 0));
  const [uiProgress, setUiProgress] = useState<VideoPlayerProgress>({
    currentTime: initialSeedSec,
    duration: 0,
    watchedSeconds: 0,
    completed: done,
    playing: false,
  });
  const antiSeekTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [volume, setVolume] = useState(50);
  const [muted, setMuted] = useState(false);
  const volumeRef = useRef(volume);
  volumeRef.current = volume;
  const mutedRef = useRef(muted);
  mutedRef.current = muted;
  const [prefsReady, setPrefsReady] = useState(false);
  const [liveQuality, setLiveQuality] = useState<string | null>(null);
  const [qualityOptions, setQualityOptions] = useState<string[]>(['default']);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [fullscreenResumeSec, setFullscreenResumeSec] = useState(0);
  const watchSyncPendingRef = useRef(false);
  const [awaitingStart, setAwaitingStart] = useState(true);
  const [hasStarted, setHasStarted] = useState(false);
  const hasStartedRef = useRef(false);
  const [ytCurtainVisible, setYtCurtainVisible] = useState(true);
  const ytCurtainVisibleRef = useRef(true);
  ytCurtainVisibleRef.current = ytCurtainVisible;
  const [ytPosterFallback, setYtPosterFallback] = useState(false);
  const [maxSeekable, setMaxSeekable] = useState(Math.max(0, Math.floor(Number(initialAtSec) || 0)));
  const maxSeekableRef = useRef(Math.max(0, Math.floor(Number(initialAtSec) || 0)));
  const ytCurtainTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingPauseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const youtubeId = youtubeIdFromUrl(videoUrl);
  const isYouTube = Boolean(youtubeId);

  const cancelPendingPause = useCallback(() => {
    if (pendingPauseTimerRef.current) {
      clearTimeout(pendingPauseTimerRef.current);
      pendingPauseTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    setPlayerError('');
    setAwaitingStart(true);
    setIsFullscreen(false);
    setFullscreenResumeSec(0);
    watchSyncPendingRef.current = false;
    if (ytCurtainTimerRef.current) {
      clearTimeout(ytCurtainTimerRef.current);
      ytCurtainTimerRef.current = null;
    }
    hasStartedRef.current = false;
    setHasStarted(false);
    ytCurtainVisibleRef.current = true;
    setYtCurtainVisible(true);
    setYtPosterFallback(false);
    const seedMax = Math.max(0, Math.floor(Number(initialAtSecRef.current) || 0));
    maxSeekableRef.current = seedMax;
    setMaxSeekable(seedMax);
    progressRef.current = {
      currentTime: seedMax,
      duration: 0,
      watchedSeconds: 0,
      completed: doneInitRef.current,
      playing: false,
    };
    setUiProgress(progressRef.current);
    cancelPendingPause();
  }, [lessonId, videoUrl, cancelPendingPause]);

  const isYtEnded = uiProgress.duration > 0 && uiProgress.currentTime >= uiProgress.duration - 0.5;
  useEffect(() => {
    if (!isYouTube) return;
    if (uiProgress.playing) {
      hasStartedRef.current = true;
      setHasStarted(true);
      if (!ytCurtainVisibleRef.current || ytCurtainTimerRef.current) return;
      ytCurtainTimerRef.current = setTimeout(() => {
        ytCurtainTimerRef.current = null;
        ytCurtainVisibleRef.current = false;
        setYtCurtainVisible(false);
      }, 300);
      return;
    }
    if (ytCurtainTimerRef.current) {
      clearTimeout(ytCurtainTimerRef.current);
      ytCurtainTimerRef.current = null;
    }
    const showPoster = !hasStarted || isYtEnded;
    ytCurtainVisibleRef.current = showPoster;
    setYtCurtainVisible(showPoster);
  }, [isYouTube, uiProgress.playing, isYtEnded, hasStarted]);

  useEffect(() => () => {
    cancelPendingPause();
    if (ytCurtainTimerRef.current) {
      clearTimeout(ytCurtainTimerRef.current);
      ytCurtainTimerRef.current = null;
    }
  }, [cancelPendingPause]);

  const progressRef = useRef<VideoPlayerProgress>({
    currentTime: initialSeedSec,
    duration: 0,
    watchedSeconds: 0,
    completed: done,
    playing: false,
  });
  const onProgressRef = useRef(onProgress);
  const onWatchedRef = useRef(onWatched);
  const doneRef = useRef(done);
  const antiSeekInitRef = useRef(antiSeekEnabled);
  const doneInitRef = useRef(done);
  const initialAtSecRef = useRef(initialAtSec);
  const maxCpRef = useRef<number | null>(maxCheckpointSec);
  maxCpRef.current = maxCheckpointSec;
  const initIdentityRef = useRef('');
  const nextIdentity = `${lessonId}::${videoUrl}`;
  if (initIdentityRef.current !== nextIdentity) {
    initIdentityRef.current = nextIdentity;
    antiSeekInitRef.current = antiSeekEnabled;
    doneInitRef.current = done;
    initialAtSecRef.current = initialAtSec;
  }
  const injectPlayerCommand = useCallback((statement: string) => {
    webViewRef.current?.injectJavaScript(
      `(function(){try{${statement}}catch(e){console.error(e);}})();true;`,
    );
  }, []);

  const triggerAntiSeekNotice = useCallback((alsoInjectHud = true) => {
    setShowAntiSeekNotice(true);
    if (alsoInjectHud) {
      injectPlayerCommand('window.__mobileShowAntiSeekHud&&window.__mobileShowAntiSeekHud();');
    }
    if (antiSeekTimerRef.current) clearTimeout(antiSeekTimerRef.current);
    antiSeekTimerRef.current = setTimeout(() => setShowAntiSeekNotice(false), 2200);
  }, [injectPlayerCommand]);

  useEffect(() => {
    return () => {
      if (antiSeekTimerRef.current) clearTimeout(antiSeekTimerRef.current);
    };
  }, []);

  useEffect(() => {
    let alive = true;
    void Promise.all([readLmsVolume(50), readLmsMuted(false)]).then(([vol, isMuted]) => {
      if (!alive) return;
      setVolume(vol);
      setMuted(isMuted);
      setPrefsReady(true);
    });
    return () => { alive = false; };
  }, []);

  const source = useMemo(() => {
    const isLocalFile = String(videoUrl || '').startsWith('file://');
    const apiOrigin = new URL(getMobileApiBaseUrl()).origin;
    const isYouTubeOrVimeo = Boolean(youtubeIdFromUrl(videoUrl) || vimeoIdFromUrl(videoUrl));
    const embedOrigin = isLocalFile
      ? 'file://'
      : (isYouTubeOrVimeo && !isPublicHttpsOrigin(apiOrigin) ? 'https://dashboard.giasutinhoc24h.com' : apiOrigin);
    const fileDir = isLocalFile ? videoUrl.slice(0, Math.max(0, videoUrl.lastIndexOf('/') + 1)) : embedOrigin;
    return {
      html: createPlayerHtml({
        videoUrl,
        embeddedUrl,
        title,
        lessonId,
        antiSeekEnabled: antiSeekInitRef.current,
        done: doneInitRef.current,
        origin: embedOrigin,
        brandedChrome,
        initialVolume: volume,
        initialMuted: muted,
        chromeBg: surfaceBg,
        initialAtSec: Math.max(initialAtSecRef.current, fullscreenResumeSec),
        autoplayOnLoad: appearance !== 'window',
      }),
      baseUrl: isLocalFile ? (fileDir || 'file://') : embedOrigin,
    };
  }, [videoUrl, embeddedUrl, title, lessonId, brandedChrome, prefsReady, surfaceBg, fullscreenResumeSec, appearance, reloadNonce]);
  onProgressRef.current = onProgress;
  onWatchedRef.current = onWatched;
  doneRef.current = done;

  useEffect(() => {
    if (!prefsReady) return;
    injectPlayerCommand(
      `window.__mobileVideoCommands&&window.__mobileVideoCommands.setFlags&&window.__mobileVideoCommands.setFlags(${JSON.stringify(Boolean(antiSeekEnabled))},${JSON.stringify(Boolean(done))});`,
    );
  }, [antiSeekEnabled, done, prefsReady, injectPlayerCommand]);

  const pauseNativeBehindCurtain = useCallback(() => {
    cancelPendingPause();
    const dur = Number(progressRef.current.duration) || 0;
    const cur = Number(progressRef.current.currentTime) || 0;
    const isEnded = dur > 0 && cur >= dur - 0.5;
    if (!hasStartedRef.current || isEnded) {
      if (ytCurtainTimerRef.current) {
        clearTimeout(ytCurtainTimerRef.current);
        ytCurtainTimerRef.current = null;
      }
      setYtCurtainVisible(true);
    }
    setUiProgress((prev) => ({ ...prev, playing: false }));
    if (isYouTube) {
      pendingPauseTimerRef.current = setTimeout(() => {
        pendingPauseTimerRef.current = null;
        injectPlayerCommand('window.__mobileVideoCommands&&window.__mobileVideoCommands.pause();');
      }, 40);
    } else {
      injectPlayerCommand('window.__mobileVideoCommands&&window.__mobileVideoCommands.pause();');
    }
  }, [cancelPendingPause, injectPlayerCommand, isYouTube]);

  useEffect(() => {
    const api: VideoPlayerApi = {
      getCurrentTime: () => progressRef.current.currentTime,
      getDuration: () => progressRef.current.duration,
      play: () => {
        cancelPendingPause();
        injectPlayerCommand('window.__mobileVideoCommands&&window.__mobileVideoCommands.play();');
      },
      pause: () => pauseNativeBehindCurtain(),
      seekTo: (sec: number, options?: { allowAdvance?: boolean }) => {
        const target = Math.max(0, Number(sec) || 0);
        const allow = Boolean(options?.allowAdvance);
        progressRef.current = { ...progressRef.current, currentTime: target };
        setUiProgress((prev) => ({ ...prev, currentTime: target }));
        injectPlayerCommand(`window.__mobileVideoCommands&&window.__mobileVideoCommands.seekTo(${target},${allow});`);
      },
    };
    if (playerApiRef) playerApiRef.current = api;
    return () => {
      if (playerApiRef?.current === api) playerApiRef.current = null;
    };
  }, [cancelPendingPause, injectPlayerCommand, pauseNativeBehindCurtain, playerApiRef]);

  const handleMessage = (event: WebViewMessageEvent) => {
    let message: PlayerMessage;
    try {
      message = JSON.parse(event.nativeEvent.data) as PlayerMessage;
    } catch (error) {
      console.error('Không đọc được dữ liệu tiến độ từ trình phát video.', error);
      setPlayerError('Không đọc được tiến độ video. Vui lòng tải lại trình phát.');
      return;
    }
    if (message.type === 'error') {
      const msg = String(message.message || '');
      if ((progressRef.current.playing || progressRef.current.duration > 0) && msg.includes('Không tải được trình phát YouTube')) {
        return;
      }
      setPlayerError(msg);
      return;
    }
    if (message.type === 'anti_seek') {
      triggerAntiSeekNotice(false);
      return;
    }
    if (message.type === 'qualities') {
      const levels = Array.isArray(message.levels) ? message.levels.map(String) : [];
      setQualityOptions(orderYouTubeQualities(levels));
      if (message.current) setLiveQuality(String(message.current));
      return;
    }
    if (message.type !== 'progress') return;
    const rawCurT = Number(message.currentTime) || 0;
    const cpCap = typeof maxCpRef.current === 'number' && maxCpRef.current > 0
      ? Math.max(0, maxCpRef.current)
      : Number.POSITIVE_INFINITY;
    const clampedCurT = Math.min(rawCurT, cpCap);
    const hitCpGate = rawCurT >= cpCap - 0.15;
    if (hitCpGate) {
      pauseNativeBehindCurtain();
      if (rawCurT > cpCap + 0.35) {
        injectPlayerCommand(`window.__mobileVideoCommands&&window.__mobileVideoCommands.seekTo(${cpCap},true);`);
      }
    }
    const progress: VideoPlayerProgress = {
      currentTime: clampedCurT,
      duration: Number(message.duration) || 0,
      watchedSeconds: Number(message.watchedSeconds) || 0,
      completed: Boolean(message.completed),
      playing: hitCpGate ? false : Boolean(message.playing),
    };
    progressRef.current = progress;
    if (clampedCurT > maxSeekableRef.current) {
      maxSeekableRef.current = clampedCurT;
      setMaxSeekable(clampedCurT);
    }
    setUiProgress((prev) => {
      if (
        Math.floor(prev.currentTime) === Math.floor(progress.currentTime)
        && prev.playing === progress.playing
        && prev.duration === progress.duration
        && prev.completed === progress.completed
      ) {
        return prev;
      }
      return progress;
    });
    if (progress.duration > 0 || progress.playing) {
      setPlayerError((prev) => (prev ? '' : prev));
    }
    if (progress.playing) {
      hasStartedRef.current = true;
      setHasStarted(true);
      setAwaitingStart(false);
    }
    if (message.playbackQuality) {
      const q = String(message.playbackQuality);
      if (q && q !== 'unknown') setLiveQuality(q);
    }
    noteStudyMediaProgress(progress.playing);
    onProgressRef.current(progress);
    if (message.eligible && !doneRef.current && !watchSyncPendingRef.current) {
      watchSyncPendingRef.current = true;
      void onWatchedRef.current().then((saved) => {
        if (saved) {
          doneRef.current = true;
          progressRef.current = { ...progressRef.current, completed: true };
          onProgressRef.current(progressRef.current);
          injectPlayerCommand('window.__mobileVideoCommands&&window.__mobileVideoCommands.markCompleted&&window.__mobileVideoCommands.markCompleted();');
        }
      }).catch((error: unknown) => {
        console.error('Không thể lưu tiến độ video đã xem.', error);
      }).finally(() => {
        watchSyncPendingRef.current = false;
      });
    }
  };

  const togglePlay = () => {
    if (uiProgress.playing) {
      pauseNativeBehindCurtain();
    } else {
      cancelPendingPause();
      const cpCap = typeof maxCpRef.current === 'number' && maxCpRef.current > 0
        ? Math.max(0, maxCpRef.current)
        : Number.POSITIVE_INFINITY;
      if (progressRef.current.currentTime >= cpCap - 0.15) {
        pauseNativeBehindCurtain();
        onProgressRef.current({ ...progressRef.current, playing: false });
        return;
      }
      setAwaitingStart(false);
      injectPlayerCommand('window.__mobileVideoCommands&&window.__mobileVideoCommands.play();');
    }
  };

  const seekLocked = antiSeekEnabled && !done;

  const seekTo = (position: number) => {
    const requested = Math.max(0, Number(position) || 0);
    const cpCap = typeof maxCpRef.current === 'number' && maxCpRef.current > 0
      ? Math.max(0, maxCpRef.current)
      : Number.POSITIVE_INFINITY;
    const watchedCap = Math.max(maxSeekableRef.current, progressRef.current.currentTime);
    const allowedCap = seekLocked ? Math.min(cpCap, watchedCap) : cpCap;
    if (seekLocked && requested > allowedCap + 0.5) {
      triggerAntiSeekNotice(true);
      return;
    }
    const target = Math.max(0, Math.min(requested, allowedCap));
    injectPlayerCommand(`window.__mobileVideoCommands&&window.__mobileVideoCommands.seekTo(${target},false);`);
    setUiProgress((prev) => ({ ...prev, currentTime: target }));
    if (target >= cpCap - 0.15) {
      pauseNativeBehindCurtain();
      onProgressRef.current({ ...progressRef.current, currentTime: target, playing: false });
    }
  };

  const applyVolume = useCallback((nextVol: number, nextMuted = mutedRef.current) => {
    const vol = Math.max(0, Math.min(100, Math.round(nextVol)));
    volumeRef.current = vol;
    mutedRef.current = nextMuted;
    setVolume(vol);
    setMuted(nextMuted);
    void writeLmsVolume(vol);
    void writeLmsMuted(nextMuted);
    injectPlayerCommand(`window.__mobileVideoCommands&&window.__mobileVideoCommands.setVolume(${vol},${nextMuted ? 'true' : 'false'});`);
  }, [injectPlayerCommand]);

  const toggleMute = useCallback(() => {
    const nextMuted = !mutedRef.current;
    const nextVol = !nextMuted && volumeRef.current === 0 ? 50 : volumeRef.current;
    volumeRef.current = nextVol;
    mutedRef.current = nextMuted;
    setVolume(nextVol);
    setMuted(nextMuted);
    void writeLmsVolume(nextVol);
    void writeLmsMuted(nextMuted);
    injectPlayerCommand(`window.__mobileVideoCommands&&window.__mobileVideoCommands.setVolume(${nextVol},${nextMuted ? 'true' : 'false'});`);
  }, [injectPlayerCommand]);

  const selectQuality = useCallback((level: string) => {
    const q = JSON.stringify(level);
    injectPlayerCommand(`window.__mobileVideoCommands&&window.__mobileVideoCommands.setQuality(${q});`);
    setLiveQuality(level);
  }, [injectPlayerCommand]);

  const playerSurfaceBg = isFullscreen ? '#000000' : surfaceBg;
  const maskBg = playerSurfaceBg;

  useEffect(() => {
    if (!brandedChrome || !isYouTube || !prefsReady) return;
    const bg = JSON.stringify(playerSurfaceBg);
    injectPlayerCommand(`window.__setPlayerChromeBg&&window.__setPlayerChromeBg(${bg});`);
  }, [playerSurfaceBg, brandedChrome, isYouTube, prefsReady, injectPlayerCommand]);
  const youtubeMasks = brandedChrome && isYouTube && !playerError && prefsReady ? (
    <>
      <View
        pointerEvents="none"
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          height: YT_IFRAME_CROP.nativeTopMaskPx,
          zIndex: 44,
          backgroundColor: maskBg,
        }}
      />
      <View
        pointerEvents="none"
        style={{
          position: 'absolute',
          bottom: 88,
          right: 0,
          width: YT_IFRAME_CROP.nativeBottomMaskWidthPx,
          height: YT_IFRAME_CROP.nativeBottomMaskPx,
          zIndex: 44,
          backgroundColor: maskBg,
        }}
      />
    </>
  ) : null;

  const playerBody = (
    <View style={{ flex: 1, position: 'relative', backgroundColor: playerSurfaceBg }}>
      {prefsReady ? (
        <NativeWebView
          key={`${lessonId}-${reloadNonce}`}
          ref={webViewRef}
          source={source}
          style={{ flex: 1, backgroundColor: playerSurfaceBg }}
          pointerEvents={brandedChrome ? 'none' : 'auto'}
          onMessage={handleMessage}
          onLoadStart={() => {
            setPlayerError('');
          }}
          onLoadEnd={() => {
            injectPlayerCommand(`window.__mobileVideoCommands&&window.__mobileVideoCommands.setVolume(${volumeRef.current},${mutedRef.current ? 'true' : 'false'});`);
          }}
          onError={(event: WebViewErrorEvent) => {
            const code = event.nativeEvent?.code;
            const description = String(event.nativeEvent?.description || '');
            if (code === -999 || code === -1 || /cancelled|canceled|aborted/i.test(description)) {
              return;
            }
            if (progressRef.current.playing || progressRef.current.duration > 0) {
              return;
            }
            setPlayerError(description || 'Không thể tải trình phát video.');
          }}
          accessibilityLabel={title}
          allowsInlineMediaPlayback
          allowsFullscreenVideo={!brandedChrome}
          mediaPlaybackRequiresUserAction={false}
          javaScriptEnabled
          domStorageEnabled
          allowFileAccess
          allowFileAccessFromFileURLs
          allowUniversalAccessFromFileURLs
          allowingReadAccessToURL={String(videoUrl || '').startsWith('file://') ? source.baseUrl : undefined}
          scrollEnabled={false}
          bounces={false}
          originWhitelist={['*']}
          startInLoadingState
        />
      ) : null}
      {brandedChrome && isYouTube && youtubeId && !playerError && prefsReady && ytCurtainVisible ? (
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            top: 0,
            right: 0,
            bottom: 0,
            left: 0,
            zIndex: 10,
            backgroundColor: '#020617',
            overflow: 'hidden',
          }}
        >
          <Image
            source={{
              uri: `https://i.ytimg.com/vi/${encodeURIComponent(youtubeId)}/${ytPosterFallback ? 'hqdefault' : 'maxresdefault'}.jpg`,
            }}
            resizeMode="cover"
            onLoad={(e) => {
              const w = e?.nativeEvent?.source?.width;
              if (typeof w === 'number' && w <= 120 && !ytPosterFallback) {
                setYtPosterFallback(true);
              }
            }}
            onError={() => {
              if (!ytPosterFallback) setYtPosterFallback(true);
            }}
            style={{ width: '100%', height: '100%', opacity: 0.9 }}
          />
          <View
            style={{
              position: 'absolute',
              top: 0,
              right: 0,
              bottom: 0,
              left: 0,
              backgroundColor: 'rgba(2, 6, 23, 0.36)',
            }}
          />
        </View>
      ) : null}
      {youtubeMasks}
      {brandedChrome && !playerError && prefsReady ? (
        <MobileLmsPlayerChrome
          overlayVariant={appearance === 'window' ? 'window' : 'default'}
          startOverlayVisible={appearance === 'window' && awaitingStart && !uiProgress.playing}
          pausedCheckpointSec={pausedCheckpointSec}
          checkpoints={checkpoints}
          onSelectCheckpoint={onSelectCheckpoint}
          isPlaying={uiProgress.playing}
          currentTime={uiProgress.currentTime}
          duration={uiProgress.duration}
          onPlay={togglePlay}
          onPause={togglePlay}
          onSeek={seekTo}
          maxSeekable={
            seekLocked && typeof maxCheckpointSec === 'number' && maxCheckpointSec > 0
              ? Math.min(maxSeekable, maxCheckpointSec)
              : maxSeekable
          }
          lockSeek={seekLocked}
          onBlockedSeek={() => triggerAntiSeekNotice(true)}
          showAntiSeekNotice={showAntiSeekNotice}
          volume={volume}
          muted={muted}
          onVolumeChange={(v) => applyVolume(v, v === 0)}
          onToggleMute={toggleMute}
          liveQuality={liveQuality}
          qualityOptions={qualityOptions}
          onSelectQuality={selectQuality}
          onOpenQualityMenu={() => injectPlayerCommand('window.__mobileVideoCommands&&window.__mobileVideoCommands.publishQualities&&window.__mobileVideoCommands.publishQualities();')}
          showQuality={false}
          isFullscreen={isFullscreen}
          onToggleFullscreen={() => {
            const next = !isFullscreen;
            const cur = Math.floor(progressRef.current.currentTime || 0);
            if (cur > 0) setFullscreenResumeSec(cur);
            setIsFullscreen(next);
            onFullscreenChange?.(next);
          }}
          rightSlot={chromeRightSlot}
        />
      ) : null}
      {typeof checkpointGateModal === 'function'
        ? checkpointGateModal({ isFullscreen })
        : checkpointGateModal}
      {playerError ? (
        <View style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, zIndex: 90, alignItems: 'center', justifyContent: 'center', padding: 16, gap: 12, backgroundColor: 'rgba(8,13,25,0.86)' }}>
          <Text style={{ color: '#FFFFFF', fontSize: typography.caption, fontWeight: '700', textAlign: 'center' }}>{playerError}</Text>
          <Pressable
            onPress={() => {
              setPlayerError('');
              setReloadNonce((n) => n + 1);
            }}
            style={{ backgroundColor: brandScale[600], paddingHorizontal: 16, paddingVertical: 8, borderRadius: 999 }}
            accessibilityRole="button"
            accessibilityLabel="Thử tải lại video"
          >
            <Text style={{ color: '#FFFFFF', fontSize: typography.caption, fontWeight: '800' }}>Thử tải lại</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );

  if (isFullscreen) {
    return (
      <Modal
        visible
        animationType="fade"
        presentationStyle="fullScreen"
        onRequestClose={() => {
          const cur = Math.floor(progressRef.current.currentTime || 0);
          if (cur > 0) setFullscreenResumeSec(cur);
          setIsFullscreen(false);
          onFullscreenChange?.(false);
        }}
      >
        <StatusBar hidden />
        <SafeAreaView style={{ flex: 1, backgroundColor: '#000000' }} edges={['top', 'bottom', 'left', 'right']}>
          {playerBody}
        </SafeAreaView>
      </Modal>
    );
  }

  return playerBody;
}
