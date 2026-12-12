# Try a campaign form locally

This pilot lets a site administrator add one choice question per publication to an existing configured form. It has no undo. Use an isolated local API with a disposable `CMS_DATA_DIR` and Source's REST backend. Hosted APIs ignore the builder setting.

## Connect one form

Enable forms on the same site in the API and Web. For the API, use the site's usual environment prefix on both settings. In a workspace, grant the authorised editor site administrator access through the agency role or scoped `CMS_ADMINS`. An inbox responder alone cannot publish.

```sh
PLATFORM_FORMS='[{"id":"custom-campaign","label":"Project enquiry","fields":[{"key":"message","type":"textarea","label":"Tell us about your project","required":true}]}]'
PLATFORM_FORM_BUILDER=custom-campaign
```

If the site already has forms, keep its other definitions in the array. Restart the local API after changing settings.

Set `PUBLIC_CONTACT_FORM_ID=custom-campaign` in Web and restart the development server. The contact page will use this form. For a different page with forms enabled, import `src/components/forms/configured.astro` as `ConfiguredForm` and render `<ConfiguredForm id="custom-campaign" />`. The island fetches the current definition in the browser. No rebuild is needed after a question is published. Read-only staging and draft previews make no form requests.

## Try a publication

1. Send a test enquiry, then leave another tab open with an unsent message.
2. In Source, open **Forms → Project enquiry → Edit form**. Enter “Which service do you need?”, put each choice on a separate line and select **Require an answer**.
3. Choose **Preview**. Try the menu at phone width. This preview shows the questions using Source controls. The website supplies the final styling. Use **Back** to correct wording before **Publish form**. Each publication uses one of 16 configured field slots.
4. If the acknowledgement is lost, use **Retry publication**. An identical retry returns the original publication. If another editor published first, review the latest form with your draft before publishing.
5. Send from the old tab. Choose **Review updated form** and check that the message remains. Select a service and send again. Compare the two submissions in Source. Only the second should include the service.

The API links additions to their predecessor under the site's local `form-revisions` directory. Keep the original configured definition stable. Changing it starts a separate history. Unsetting `PLATFORM_FORM_BUILDER` restores the configured definition and retains the local history. Unset `PUBLIC_CONTACT_FORM_ID` and restart Web to restore the standard contact form. Neither action rewrites submissions.
