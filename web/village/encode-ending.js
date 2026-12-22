/*! Includes Mediabunny 1.66.5, MPL-2.0. Source: https://www.npmjs.com/package/mediabunny/v/1.66.5. See mediabunny-LICENSE.txt. */
import {BufferTarget, CanvasSource, Mp4OutputFormat, Output, WebMOutputFormat, canEncodeVideo} from 'mediabunny';

export async function encodeEnding(canvas,duration,render,progress,signal,fps=24){
  const baseRate=canvas.width>=3840?65_000_000:canvas.width>=1920?12_000_000:5_000_000;
  const bitrate=Math.round(baseRate*fps/24);
  const formats=[
    ['avc','video/mp4; codecs="avc1.42001f"',Mp4OutputFormat],
    ['vp8','video/webm; codecs="vp8"',WebMOutputFormat],
    ['vp9','video/webm; codecs="vp9"',WebMOutputFormat]
  ];
  const probe=document.createElement('video');
  let format;
  for(const option of formats){
    if(probe.canPlayType(option[1]) && await canEncodeVideo(option[0],{
      width:canvas.width,height:canvas.height,bitrate,frameRate:fps
    })){format=option;break;}
  }
  if(!format)throw new Error('이 브라우저에서는 영상을 만들 수 없어요. 최신 Chrome이나 Edge에서 준비해 주세요.');
  const [codec,type,Container]=format;
  const target=new BufferTarget(),output=new Output({format:new Container(),target});
  const source=new CanvasSource(canvas,{codec,bitrate,keyFrameInterval:1});
  output.addVideoTrack(source,{frameRate:fps});
  try{
    signal.throwIfAborted();
    await output.start();
    const frames=Math.ceil(duration*fps/1000);
    let lastYield=performance.now();
    for(let i=0;i<frames;i++){
      signal.throwIfAborted();
      await render(i*1000/fps);
      await source.add(i/fps,1/fps);
      if(performance.now()-lastYield>50){
        await progress(Math.floor(99*(i+1)/frames));
        await new Promise(resolve=>setTimeout(resolve,0));
        lastYield=performance.now();
      }
    }
    signal.throwIfAborted();
    await output.finalize();
    return new Blob([target.buffer],{type:type.split(';')[0]});
  }finally{
    if(output.state==='started')await output.cancel();
  }
}
