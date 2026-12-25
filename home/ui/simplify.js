// Woulder's patterns are written in simplified characters. This reads traditional ones the same way,
// as far as the patterns use them: every sign in the first list has its simplified form below it.
const FROM = '誰麼麽這個網頁聲樂謝見聯繫係郵簡歷曆買價錢覽託約幾歲裡裏結學畢業讀書創設計薦歡獎獲穫軟術編壞開無話愛厲難過傷獨單說説機殺殘輕鬱憂樓沒嗎們來時東遊戲紙願寫畫頭電關閉紅問題負責團隊著撐僱兒別動壓夠尋對幣幫幹廠弔後慮戀摺敵於會樹減滾潰產産癥發碼積紹絕絶給義聽蕭藍藥記試請購載迴錄録閃隱離頓顏顔鯊麵點還賣從間夢島燈門線塊種樣';
const TO = '谁么么这个网页声乐谢见联系系邮简历历买价钱览托约几岁里里结学毕业读书创设计荐欢奖获获软术编坏开无话爱厉难过伤独单说说机杀残轻郁忧楼没吗们来时东游戏纸愿写画头电关闭红问题负责团队着撑雇儿别动压够寻对币帮干厂吊后虑恋折敌于会树减滚溃产产症发码积绍绝绝给义听萧蓝药记试请购载回录录闪隐离顿颜颜鲨面点还卖从间梦岛灯门线块种样';
const TABLE = new Map([...FROM].map((c, i) => [c, [...TO][i]]));

export const simplify = (text) => text.replace(/\p{Script=Han}/gu, (c) => TABLE.get(c) ?? c);
