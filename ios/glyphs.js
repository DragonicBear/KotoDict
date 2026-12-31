// Remove the tile rim, then compare normalized silhouettes with local Japanese fonts.
const TileReader=(()=>{
    const side=96,dim=24;
    let templates;
    function locate(image){
        const canvas=document.createElement('canvas');
        const w=canvas.width=588,h=Math.round(image.height*w/image.width);
        if(h>2500||h<200)return null;
        canvas.height=h;
        const ctx=canvas.getContext('2d');
        ctx.drawImage(image,0,0,w,h);
        const data=ctx.getImageData(0,0,w,h).data;
        const light=(x,y)=>{
            const p=4*(Math.round(y)*w+Math.round(x));
            return (data[p]+data[p+1]+data[p+2])/3;
        };
        // Pair opposite edges. A horizontal banner or a single bright hazard
        // should not outweigh the few exposed circular rims on a busy board.
        const rays=Array.from({length:8},(_,i)=>[Math.cos(i*Math.PI/8),Math.sin(i*Math.PI/8)]);
        let best={score:0};
        for(let width=90;width<=100;width++){
            const pitch=w*width/700;
            for(let cy=Math.ceil(h*.28);cy<=h*.70;cy++){
                for(const fraction of [.39,.405,.42,.435]){
                    let score=0,rims=0;
                    for(let i=-3;i<=3;i++){
                        const cx=w/2+i*pitch;
                        let support=0;
                        for(const [x,y] of rays){
                            const dx=x*pitch,dy=y*pitch;
                            const edge=Math.min(light(cx+dx*fraction,cy+dy*fraction),
                                                light(cx-dx*fraction,cy-dy*fraction));
                            if(edge<155)continue;
                            const outside=Math.max(light(cx+dx*.47,cy+dy*.47),
                                                   light(cx-dx*.47,cy-dy*.47));
                            support+=Math.max(0,Math.min(120,edge-outside));
                        }
                        if(support>350)rims++;
                        score+=support;
                    }
                    if(rims>=2&&score>best.score)best={width,y:100*(cy+.5-pitch/2)/(h-pitch),score};
                }
            }
        }
        return best.score?best:null;
    }
    function shape(mask){
        let l=side,r=0,t=side,b=0,n=0;
        for(let i=0;i<mask.length;i++)if(mask[i]){
            const x=i%side,y=Math.floor(i/side);
            l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y);n++;
        }
        if(n<90||n>3400||b-t<13||r-l<5)return null;
        const w=r-l+1,h=b-t+1;
        const pixels=new Float32Array(dim*dim);
        for(let y=t;y<=b;y++)for(let x=l;x<=r;x++){
            if(mask[y*side+x]){
                const pos=Math.floor((y-t)*dim/h)*dim+Math.floor((x-l)*dim/w);
                pixels[pos]=Math.min(1,pixels[pos]+dim*dim/(w*h));
            }
        }
        return {pixels,w,h,l,t,mask};
    }
    function glyphs(){
        const canvas=document.createElement('canvas');
        canvas.width=canvas.height=side;
        const ctx=canvas.getContext('2d',{willReadFrequently:true});
        ctx.textBaseline='middle';ctx.textAlign='center';ctx.lineJoin='round';
        const entries=[];
        for(const weight of [500,900]){
            ctx.font=weight+' 66px "Hiragino Sans","Noto Sans CJK JP",sans-serif';
            for(const c of 'あいうえおかきくけこさしすせそたちつてとなにぬねのはひふへほまみむめもやゆよらりるれろわをんがぎぐげござじずぜぞだぢづでどばびぶべぼぱぴぷぺぽ'){
                ctx.clearRect(0,0,side,side);ctx.fillText(c,48,49);
                if(weight===900){ctx.lineWidth=2;ctx.strokeText(c,48,49)}
                const rgba=ctx.getImageData(0,0,side,side).data;
                const ref=shape(Uint8Array.from({length:side*side},(_,i)=>rgba[i*4+3]>120));
                if(ref)entries.push({c,...ref});
            }
        }
        return entries;
    }
    function match(s){
        if(!templates)templates=glyphs();
        let best={score:0,letter:''};
        for(const ref of templates){
            let dot=0,norm=0;
            for(let i=0;i<s.pixels.length;i++){
                const a=s.pixels[i],b=ref.pixels[i];
                dot+=a*b;norm+=a*a+b*b;
            }
            const score=2*dot/norm-.1*Math.abs(Math.log(s.w*ref.h/s.h/ref.w));
            if(score>best.score)best={letter:ref.c,score};
        }
        return best;
    }
    // Blue haze and purple grids can match the navy mask. Actual board
    // kana have a pale outline next to dark strokes well inside the rim.
    function hasOutlinedStroke(rgba,mask){
        let hits=0;
        for(let y=22;y<74;y++)for(let x=22;x<74;x++){
            const i=y*side+x;
            if(!mask[i]||(x-47.5)**2+(y-47.5)**2>26**2)continue;
            for(const delta of [-3,3,-3*side,3*side]){
                const p=4*(i+delta);
                if(Math.min(rgba[p],rgba[p+1],rgba[p+2])>=180){
                    if(++hits>=30)return true;
                    break;
                }
            }
        }
        return false;
    }
    function extract(ctx,hand=false,board=false){
        const rgba=ctx.getImageData(0,0,side,side).data;
        const navy=new Uint8Array(side*side),black=new Uint8Array(side*side);
        let pale=0;
        for(let i=0;i<navy.length;i++){
            if((i%side-47.5)**2+(Math.floor(i/side)-47.5)**2>35**2)continue;
            const r=rgba[4*i],g=rgba[4*i+1],b=rgba[4*i+2];
            if(r>125&&g>125&&b>125)pale++;
            // Dark purple medallions can otherwise merge with the navy letter.
            if(r<86&&g<100&&b>r+20&&b>g+9&&(!hand||g+4>=r&&b<160))navy[i]=1;
            if((r+g+b)/3<92)black[i]=1;
        }
        const glyph=shape(navy)||(pale>800?shape(black):null);
        if(board&&glyph&&!hasOutlinedStroke(rgba,glyph.mask))return null;
        return glyph;
    }
    async function read(s,board=false){
        if(!s)return '';
        const {letter,score}=match(s);
        const backup=score>.53?letter:'';
        // Repeat the isolated kana so Vision sees a text line.
        const tile=document.createElement('canvas'),row=document.createElement('canvas');
        tile.width=tile.height=side;row.width=512;row.height=192;
        const target=tile.getContext('2d'),img=target.createImageData(side,side);
        s.mask.forEach((v,i)=>{img.data[4*i+3]=v?255:0});
        target.putImageData(img,0,0);
        const ctx=row.getContext('2d');
        ctx.fillStyle='white';ctx.fillRect(0,0,512,192);
        const k=132/Math.max(s.w,s.h);
        for(let i=0;i<3;i++)ctx.drawImage(tile,s.l,s.t,s.w,s.h,96+160*i-s.w*k/2,96-s.h*k/2,s.w*k,s.h*k);
        const chars=[...await vision(row)];
        const consensus=chars.find(c=>chars.filter(x=>x===c).length>=2);
        const result=consensus||(score>.73||chars.length!==1?backup:chars[0]);
        // Both recognizers scale away the size distinction. On the board
        // ょ is about 30px tall per 81px pitch, よ about 38px. Borderline
        // small letters are inset from the top and shifted to the right.
        if(board&&(result==='よ'||result==='ょ')){
            const inset=s.t>=side*.32&&s.l+s.w/2>side*.53;
            return s.h<=side*(inset ? .45 : .42)?'ょ':'よ';
        }
        return result;
    }
    async function vision(row){
        try{
            const bridge=window.webkit?.messageHandlers?.readCell;
            if(!bridge)return '';
            let timer;
            const timeout=new Promise(resolve=>timer=setTimeout(()=>resolve(''),3000));
            const text=await Promise.race([bridge.postMessage(row.toDataURL().split(',')[1]),timeout]).finally(()=>clearTimeout(timer));
            const chars=[...String(text).normalize('NFKC')].filter(x=>/[ぁ-ゖァ-ヶ]/.test(x)).map(c=>wanakana.toHiragana(c));
            return chars.join('');
        }catch{return ''}
    }
    return {locate,extract,read,vision,side};
})();
