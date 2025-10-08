import axios from "axios";
import config from "../configs/config.js";
import { coerceRequestBody } from "../helpers/helper.js";
import WebinarService from "../services/WebinarService.js";
import catcher from "../utils/catcher.js";
import jwt from 'jsonwebtoken';
import { KJUR } from 'jsrsasign'
import Settings from "../models/SettingsModel.js";
import fetchByRole from "../services/fetchByRole.js";
 
const WebinarController = {
getMyWebinars: catcher(async (req, res) => {
const { userId } = req.user;
const { date } = req.query;
 
const dateObj = new Date(date);
const formattedDate = dateObj.toISOString().split('T')[0];
const endOfMonth = new Date(dateObj.getFullYear(), dateObj.getMonth() + 1, 0);
const formattedDate2 = endOfMonth.toISOString().split('T')[0]; // End of the month
 
console.log("WebinarController -> getMyWebinars -> formattedDate", formattedDate, formattedDate2)
 
const webinars = await WebinarService.getMyWebinars(userId, formattedDate, formattedDate2);
res.json({data: webinars});
}),
getWebinarById: catcher(async (req, res) => {
const { id } = req.params;
const webinar = await WebinarService.getWebinarById(id);
res.json({data: webinar});
}),
getJwtToken: catcher(async (req, res) => {
const apiKey = 'Q5xCM6pR7mNP9tGGlnXag';
const apiSecret = 'cf25KAUNpyqIaTlKfLtTrJXrae4Ow6Id'; // Replace with your Zoom API Secret
 
const payload = {
iss: apiKey, // API Key as the issuer
exp: Math.floor(Date.now() / 1000) + 60 * 60, // Token expiration (1 hour)
};
 
const token = jwt.sign(payload, apiSecret);
 
res.json({data: token});
}),
getJwtTokenV2: catcher(async (req, res) => {
const requestBody = coerceRequestBody(req.body);
console.log(requestBody,"requestBody")
const apiKey = requestBody.apiKey;
const { meetingNumber, role, expirationSeconds } = requestBody
const iat = Math.floor(Date.now() / 1000)
const exp = expirationSeconds ? iat + expirationSeconds : iat + 60 * 60 * 2
const oHeader = { alg: 'HS256', typ: 'JWT' }
const filters = {};
const filterBy = fetchByRole({user:req?.user, filters})
const settings = await Settings.findOne(filterBy)
console.log(settings,"FLAG 3")
const oPayload = {
appKey: "Q5xCM6pR7mNP9tGGlnXag",
sdkKey: "Q5xCM6pR7mNP9tGGlnXag",
mn: meetingNumber,
role,
iat,
exp,
tokenExp: exp
}
 
const sHeader = JSON.stringify(oHeader)
const sPayload = JSON.stringify(oPayload)
const sdkJWT = KJUR.jws.JWS.sign('HS256', sHeader, sPayload, "cf25KAUNpyqIaTlKfLtTrJXrae4Ow6Id");
const token = Buffer.from(`7gm_HCRR3eMBJeXTqfo_w:dWL4NWfT0IfY84SQ4F7JZMecgHanOY0G`).toString('base64');
console.log(token,"Token flag", settings?.zoomAccountId,settings.zoomMeetingSdkKey,"client id",settings?.zoomMeetingSdkSecret,"clientsecret") 
console.log("zoomAccountId",settings?.zoomAccountId);
console.log("ClientId",settings?.zoomMeetingSdkKey);
console.log("Client Secreat",settings?.zoomMeetingSdkSecret);
const atResponse = await axios.post(`https://zoom.us/oauth/token?grant_type=account_credentials&account_id=IiC8a4E0Q46y3dPrkkVi5w`, null, {
headers: {
'Authorization': `Basic ${token}`,
'Content-Type': 'application/x-www-form-urlencoded'
}
});
console.log(atResponse,"FLAG 4")
console.log(atResponse.data.access_token)
const access_token = atResponse.data.access_token;
const zakResponse = await axios.get('https://zoom.us/v2/users/me/token?type=zak',
{
headers: {
'Authorization': 'Bearer ' + access_token,
'Content-Type': 'application/x-www-form-urlencoded'
}
});
 
console.log(zakResponse.data,"FLAG 5")
const zakToken = zakResponse.data.token;
return res.json({ signature: sdkJWT, zakToken })
}),
getUpcomingWebinar: catcher(async (req, res) => {
const { userId } = req.user;
const webinar = await WebinarService.getUpcomingWebinar(userId);
res.json({data: webinar});
})
 
};
 
export default WebinarController;