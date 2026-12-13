// Sample inside the medallion, away from both the navy kana and decorative wings.
const HandVision=(()=>{
    function element(ctx,board=false){
        const side=ctx.canvas.width,rgba=ctx.getImageData(0,0,side,side).data;
        const counts={火:0,水:0,木:0,光:0,闇:0,冥:0};
        // Placed tiles have a narrower interior and a gold rim. Keep the
        // rim out of the hue sample so it cannot turn another element into 光.
        const inner=board ? .245 : .29,outer=board ? .36 : .415;
        let pale=0,pink=0,total=0,gold=0,rim=0;
        for(let i=0;i<rgba.length;i+=4){
            const x=(i/4%side+.5)/side-.5,y=(Math.floor(i/4/side)+.5)/side-.5;
            const r2=x*x+y*y;

            const r=rgba[i],g=rgba[i+1],b=rgba[i+2],hi=Math.max(r,g,b),lo=Math.min(r,g,b),d=hi-lo;
            if(board&&r2>.375**2&&r2<.45**2){
                rim++;
                if(r>185&&g>130&&r>b+48&&g>b+18)gold++;
            }
            if(r2<inner**2||r2>outer**2||y<-.32)continue;
            total++;
            if(lo>172&&hi>224){pale++;if(r>g+9)pink++}
            if(d<32||d<hi*.24||hi<38)continue;
            const hue=(360+60*(hi===r?(g-b)/d:hi===g?2+(b-r)/d:4+(r-g)/d))%360;
            if(hue>345||hue<23)counts.火++;
            else if(hue<68)counts.光++;
            else if(hue<166)counts.木++;
            else if(hue<246){if(hi>112)counts.水++}
            else if(hi<145)counts.冥++;
            else counts.闇++;
        }
        // A gold border also separates the pale sky element from silver
        // fixed letters. Ignore weakly tinted shadows on empty slots.
        const gilded=board&&gold>rim*.09;
        if(board&&!gilded&&pale<total*.15&&Math.max(...Object.values(counts))<total*.52)return '';
        const ranked=Object.entries(counts).sort((a,b)=>b[1]-a[1]);
        if(counts.木>total*.06&&counts.水>total*.06&&ranked[3][1]>total*.045)return '虹';
        if(pale>total*.55&&(pink>total*.04||gilded)&&ranked[0][1]<total*.18)return '天';
        if(ranked[0][1]<total*.28||ranked[0][1]<ranked[1][1]*1.35)return '';
        return ranked[0][0];
    }

    // Unwrap the arc above the main letter. Coordinates are in units of the
    // reference screen width so downscaled screenshots use the same geometry.
    function strip(image,cx,cy){
        const scale=image.width/591;
        const canvas=document.createElement('canvas');
        canvas.width=384;canvas.height=84;
        const ctx=canvas.getContext('2d',{willReadFrequently:true});
        const source=document.createElement('canvas');
        source.width=384;source.height=240;
        const src=source.getContext('2d');
        src.drawImage(image,cx-64*scale,cy-66*scale,128*scale,80*scale,0,0,384,240);
        const pixels=src.getImageData(0,0,384,240).data;
        const row=ctx.createImageData(384,84);
        for(let x=0;x<384;x++){
            const angle=(x-192)/165;
            for(let y=0;y<84;y++){
                const radius=207-y;
                const sx=Math.round(192+radius*Math.sin(angle)),sy=Math.round(240-radius*Math.cos(angle));
                const k=(sy*384+sx)*4;
                const i=(y*384+x)*4;
                const white=sx>=0&&sx<384&&pixels[k]>154&&pixels[k+1]>172&&pixels[k+2]>185;
                row.data[i]=row.data[i+1]=row.data[i+2]=white?0:255;
                row.data[i+3]=255;
            }
        }
        // Keep pale strokes bounded by dark outlines. Discard bright scenery.
        let ink=0;
        for(let x=0;x<384;x++){
            let start=0;
            for(let y=0;y<=84;y++){
                if(y<84&&!row.data[(y*384+x)*4])continue;
                if(start<4||y>80||y-start>52){
                    for(let j=start;j<y;j++){
                        const k=(j*384+x)*4;
                        row.data[k]=row.data[k+1]=row.data[k+2]=255;
                    }
                }else ink+=y-start;
                start=y+1;
            }
        }
        if(ink<420||ink>11000)return null;
        ctx.putImageData(row,0,0);
        return canvas;
    }

    // Compare the entire line to plausible readings when Vision cannot read it.
    // Score each candidate against the same centred arc at several tracking widths.
    function compare(canvas,candidates){
        const text=[...new Set(candidates.flatMap(u=>[u.hiragana,u.chars?.map(v=>v.val).join('')]).filter(s=>s&&s.length>=2&&s.length<=7))];
        const {width:w,height:h}=canvas;
        const sample=canvas.getContext('2d').getImageData(0,0,w,h).data;
        const pattern=document.createElement('canvas');
        pattern.width=w;pattern.height=h;
        const ctx=pattern.getContext('2d',{willReadFrequently:true});
        ctx.textBaseline='middle';ctx.textAlign='center';
        ctx.font='900 49px "Hiragino Sans","Noto Sans CJK JP",sans-serif';
        const scores=text.map(s=>{
            let best=0;
            for(const pitch of [48,52,56]){
                ctx.clearRect(0,0,w,h);
                [...s].forEach((c,i)=>ctx.fillText(c,w/2+pitch*(i-(s.length-1)/2),h/2));
                const ref=ctx.getImageData(0,0,w,h).data;
                for(let dy=-9;dy<=9;dy+=3)for(let dx=-6;dx<=6;dx+=3){
                    let both=0,total=0;
                    for(let y=9;y<h-9;y+=2)for(let x=6;x<w-6;x+=2){
                        const a=Number(ref[4*(y*w+x)+3]>96),b=Number(!sample[4*((y+dy)*w+x+dx)]);
                        both+=a*b;total+=a+b;
                    }
                    best=Math.max(best,2*both/(total||1));
                }
            }
            return {s,best};
        }).sort((a,b)=>b.best-a.best);
        return scores[0]?.best>.57&&scores[0].best-(scores[1]?.best||0)>.055?scores[0].s:'';
    }
    async function subletters(image,cx,cy,candidates){
        const canvas=strip(image,cx,cy);
        if(!canvas)return '';
        const line=await TileReader.vision(canvas);
        const valid=line.length>=2&&line.length<=8;
        if(valid&&candidates.some(u=>lineScore(u,line)===16))return line;
        return compare(canvas,candidates)||(valid?line:'');
    }
    return {element,subletters};
})();
