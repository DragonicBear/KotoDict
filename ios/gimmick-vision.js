// Work in reference pixels per tile. The badges extend above the letter crop.
function scanGimmicks(image,left,top,size){
    const canvas=document.createElement('canvas');
    canvas.width=81*7;canvas.height=100;
    const ctx=canvas.getContext('2d');
    ctx.drawImage(image,left,top+size/2-size*65/81,size*7,size*100/81,0,0,canvas.width,100);
    const data=ctx.getImageData(0,0,canvas.width,100).data;
    return Array.from({length:7},(_,i)=>{
        const offset=40+i*81;
        function test(x,y,match){
            const p=((65+y)*canvas.width+offset+x)*4;
            return match(data[p],data[p+1],data[p+2]);
        }
        // Copy has evenly spaced bright lines in both axes on dark violet.
        const violet=(r,g,b)=>b>g+20&&b>r+12;
        const lines=[Array(45).fill(0),Array(45).fill(0)];
        let purple=0;
        for(let y=-22;y<=22;y++)for(let x=-22;x<=22;x++){
            if(!test(x,y,violet))continue;
            purple++;
            const p=((65+y)*canvas.width+offset+x)*4;
            const light=(data[p]+data[p+1]+data[p+2])/3;
            lines[0][x+22]+=light/45;
            lines[1][y+22]+=light/45;
        }
        function striped(line){
            let peaks=0;
            for(let j=3;j<line.length-3;j++){
                if(line[j]>line[j-1]&&line[j]>=line[j+1]&&
                   line[j]>Math.max(line[j-3],line[j+3])+16)peaks++;
            }
            return peaks>=3;
        }
        if(purple>1150&&lines.every(striped))return 'copy';

        // Weakening shows a pair of cyan, white-edged downward chevrons.
        const cyan=(r,g,b)=>b>155&&g>110&&b>r+48&&g>r+25;
        const white=(r,g,b)=>Math.min(r,g,b)>191;
        const highlight=(r,g,b)=>r>147&&g>181&&b>196;
        function chevron(x,y){
            let blue=0,bright=0;
            for(let dx=-7;dx<=7;dx++){
                const tip=y-Math.round(Math.abs(dx)*.8);
                let c=false,w=false;
                for(let dy=-3;dy<=3;dy++){
                    c ||= test(x+dx,tip+dy,cyan);
                    w ||= test(x+dx,tip+dy,highlight);
                }
                if(c)blue++;
                if(w)bright++;
            }
            return blue>=10&&bright>=5;
        }
        if(purple>700){
            for(let x=24;x<=30;x++)for(let y=-23;y<=-17;y++)
                if(chevron(x,y)&&chevron(x,y+12))return 'weakening';
        }

        // Shock has a white bolt inside a round magenta badge at upper right.
        const pink=(r,g,b)=>r>105&&b>135&&r>g+30&&b>g+45;
        let glow=0,bolt=0,upper=0,lower=0;
        for(let y=-15;y<=15;y++)for(let x=-12;x<=12;x++){
            if(x*x+y*y>225)continue;
            if(test(28+x,-40+y,pink))glow++;
            if(Math.abs(x)<=6&&test(28+x,-40+y,white)){
                bolt++;
                if(y<-4)upper++;
                if(y>4)lower++;
            }
        }
        return glow>235&&bolt>38&&upper>6&&lower>6?'shock':'';
    });
}
