declare interface ISrmWebPartStrings {
  PropertyPaneDescription: string;
  ListConfigurationGroupName: string;
  MeetingRoomListTitleFieldLabel: string;
  RegistrationListTitleFieldLabel: string;
  TargetSiteUrlFieldLabel: string;
  TargetSiteUrlFieldDescription: string;
}

declare module 'SrmWebPartStrings' {
  const strings: ISrmWebPartStrings;
  export = strings;
}
