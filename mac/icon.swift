import AppKit

let path=CommandLine.arguments[1]
for pt in [16,32,128,256,512] {
    for scale in [1,2] {
        let size=pt*scale
        let img=NSImage(size:NSSize(width:size,height:size))
        img.lockFocus()
        let ctx=NSGraphicsContext.current!.cgContext
        ctx.scaleBy(x:CGFloat(size)/1024,y:CGFloat(size)/1024)
        let bg=NSBezierPath(roundedRect:NSRect(x:58,y:58,width:908,height:908),xRadius:204,yRadius:204)
        NSGradient(starting:NSColor(srgbRed:0.075,green:0.08,blue:0.10,alpha:1),
                   ending:NSColor(srgbRed:0.20,green:0.215,blue:0.25,alpha:1))!.draw(in:bg,angle:90)
        NSColor.white.withAlphaComponent(0.18).setStroke()
        bg.lineWidth=5
        bg.stroke()
        let center=NSPoint(x:512,y:512)
        NSColor(srgbRed:0.39,green:0.61,blue:1,alpha:1).setStroke()
        for radius:CGFloat in [306,168] {
            let ring=NSBezierPath()
            ring.appendArc(withCenter:center,radius:radius,startAngle:70,endAngle:380,clockwise:false)
            ring.lineWidth=63
            ring.lineCapStyle = .butt
            ring.stroke()
        }
        let sweep=NSBezierPath()
        sweep.move(to:center)
        sweep.line(to:NSPoint(x:818,y:818))
        sweep.lineWidth=65
        sweep.stroke()
        NSColor(srgbRed:0.39,green:0.61,blue:1,alpha:1).setFill()
        NSBezierPath(ovalIn:NSRect(x:446,y:446,width:132,height:132)).fill()
        img.unlockFocus()
        let rep=NSBitmapImageRep(data:img.tiffRepresentation!)!
        let name="icon_\(pt)x\(pt)"+(scale==2 ? "@2x":"")+".png"
        try rep.representation(using:.png,properties:[:])!.write(to:URL(fileURLWithPath:path+"/"+name))
    }
}
