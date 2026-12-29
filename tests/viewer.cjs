const {chromium}=require('playwright-core')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const cases=JSON.parse(fs.readFileSync('results/index.json','utf8'))
async function test(){
  const browser=await chromium.launch({channel:'chrome',headless:true})
  try{
    const page=await browser.newPage({viewport:{width:1330,height:1000}})
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    page.on('console',m=>{if(m.type()==='error')console.log(m.text())})
    // Test the Pages snapshot without relying on a second copy from the raw CDN.
    await page.route('https://raw.githubusercontent.com/**',r=>r.abort())
    await page.goto('http://127.0.0.1:8877/')
    const ready=async k=>{
      await page.locator('#canvas'+k).waitFor()
      await page.locator('#msg'+k).waitFor({state:'hidden',timeout:15000})
      assert(await page.locator('#canvas'+k).evaluate(el=>{
        let x=el.getContext('2d').getImageData(0,0,el.width,el.height).data
        return x.filter((n,i)=>i%4===3&&n>0).length>400
      }))
    }
    await ready(0)
    await page.locator('#cl').click()
    await ready(0)
    await page.locator('#project0').selectOption('lower')
    await page.locator('#flow0').selectOption('4.391078')
    await page.locator('#pair').click()
    await page.locator('#basis').selectOption('custom')
    await ready(0);await ready(1)
    assert.equal(await page.locator('#project1').inputValue(),'sharp')
    assert.equal(await page.locator('#flow1').inputValue(),'4.391078')
    await page.locator('#plane').click()
    await ready(0);await ready(1)
    await page.locator('#pair').click()
    await page.locator('#project0').selectOption('martin')
    await page.locator('#basis').selectOption('auto')
    await ready(0)
    const text=await page.locator('.model .stats').innerText()
    console.log('Martin at 1.16 gpm',text)
    assert(text.includes('412.92')&&text.includes('94.0'))
    await page.locator('.context a').click()
    await page.locator('#clock').waitFor()
    assert.equal(await page.locator('#hours').inputValue(),'7')
    assert.equal(await page.locator('#rate').inputValue(),'412.92')
    await page.locator('#navcompare').click()
    await page.locator('#quantity').selectOption('outlet')
    assert.equal(await page.locator('a.cell').count(),cases.length)
    assert.equal(await page.locator('.thesis tbody tr').count(),5)
    await page.setViewportSize({width:390,height:864})
    await page.locator('.thesis tbody tr').last().locator('a').first().click()
    await ready(0)
    assert.equal(await page.locator('#flow0').inputValue(),'8.517177')
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1))
    assert.deepEqual(errors,[])
    console.log('Desktop and narrow-screen checks passed for',cases.length,'entries')
  }finally{await browser.close()}
}
test().catch(e=>{console.error(e);process.exitCode=1})
