import { durationWords, mediaLine, mediaRows, seekAt } from '../../../../../packages/core/src/viewer/media.ts';
import { pdfDateWords, paperWords } from '../../../../../packages/core/src/viewer/pdf.ts';
for (const s of [59.96, 119.6, 3599.6, 7199, 7199.9, 86399.5, 0, -1, 1e12]) console.log(s, '->', durationWords(s));
for (const d of ["D:20250299", "D:20251340250", "D:20251231246099Z", "D:2025", "D:20250302180000+25'00'", "D:20250302180000-05'30'"]) console.log(d, '->', pdfDateWords(d));
console.log(paperWords({w:595.28,h:841.89}), '|', paperWords({w:0,h:0}), '|', paperWords({w:612,h:792}));
const f={container:'mp3',brand:null,duration:200,durationFrom:'bitrate',fragmented:false,boxes:[],indexFirst:null,tracks:[{kind:'audio',codec:'mp3',codecName:'MP3',codecs:null,compressor:null,width:null,height:null,frameRate:null,frameRateAverage:false,frames:null,channels:2,sampleRate:44100,bits:null}],tags:[],pcm:null};
console.log(mediaLine(f)); console.log(mediaRows(f,3200000,true));
