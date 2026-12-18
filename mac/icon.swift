import AppKit
let path = CommandLine.arguments[1]
for pt in [16,32,128,256,512] {
  for scale in [1,2] {
    let size=pt*scale
    let img=NSImage(size:NSSize(width:size,height:size))
    img.lockFocus()
    let ctx=NSGraphicsContext.current!.cgContext
    ctx.scaleBy(x:CGFloat(size)/1024,y:CGFloat(size)/1024)
    let bg=NSBezierPath(roundedRect:NSRect(x:50,y:50,width:924,height:924),xRadius:210,yRadius:210)
    NSGradient(starting:NSColor(srgbRed:0.1,green:0.22,blue:0.26,alpha:1),ending:NSColor(srgbRed:0.02,green:0.055,blue:0.1,alpha:1))!.draw(in:bg,angle:90)
    let mint=NSColor(srgbRed:0.45,green:0.98,blue:0.78,alpha:1)
    for radius:CGFloat in [325,210,92] {
      let ring=NSBezierPath(ovalIn:NSRect(x:512-radius,y:512-radius,width:2*radius,height:2*radius))
      ring.lineWidth=radius==325 ? 34:20
      mint.withAlphaComponent(radius==325 ? 0.95:0.35).setStroke()
      ring.stroke()
    }
    mint.setStroke()
    let sweep=NSBezierPath()
    sweep.lineCapStyle = .round
    sweep.lineWidth=46
    sweep.move(to:NSPoint(x:512,y:512))
    sweep.line(to:NSPoint(x:737,y:737))
    sweep.stroke()
    mint.setFill()
    for (x,y) in [(512,512),(320,610),(673,360)] {
      NSBezierPath(ovalIn:NSRect(x:x-43,y:y-43,width:86,height:86)).fill()
    }
    img.unlockFocus()
    let rep=NSBitmapImageRep(data:img.tiffRepresentation!)!
    let name="icon_\(pt)x\(pt)"+(scale==2 ? "@2x":"")+".png"
    try rep.representation(using:.png,properties:[:])!.write(to:URL(fileURLWithPath:path+"/"+name))
  }
}
