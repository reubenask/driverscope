// Canonical 1600 × 900 frame expressed in units of 1% of frame height.
// Retain the study lens and horizontal bearings. Shift the road and all of
// its object-locked cues together to make room for the physical dashboard.
export const driverGlass=Object.freeze({horizon:33,mirrorShift:47,line:55,band:54,fixed:38})

// Approximate the fixed 16:9 cabin silhouette in the same coordinates as
// the projection. The side window reopens to the left of the A-pillar.
const pillarLeft=y=>1.19*(y-32),pillarRight=y=>.94*(y-13),dash=57.5
export function throughCabin(x,y,width){
 if(x<=0||x>=width||y<0||y>=dash)return false
 if(Math.abs(x-width/2-driverGlass.mirrorShift)<25&&y<18)return false
 if(x<pillarRight(y)&&x>pillarLeft(y))return false
 return !(y>45&&x>=10.5&&x<=18)
}

// Clip the whole projected ring and its stem, including cases where the
// contact point is still clear but part of the ring crosses the pillar.
export function clipCabin(c,width){
 c.beginPath()
 c.rect(0,0,width,dash)
 c.moveTo(0,13)
 c.lineTo(pillarRight(dash),dash)
 c.lineTo(pillarLeft(dash),dash)
 c.lineTo(0,32)
 c.closePath()
 c.clip('evenodd')
 c.beginPath()
 c.rect(0,0,width,dash)
 c.rect(10.5,45,7.5,dash-45)
 c.rect(width/2+driverGlass.mirrorShift-25,0,50,18)
 c.clip('evenodd')
}
