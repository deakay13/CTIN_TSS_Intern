declare interface ITssWebPartStrings {
  PropertyPaneDescription: string;
  ListConfigurationGroupName: string;
  MeetingRoomListTitleFieldLabel: string;
  RegistrationListTitleFieldLabel: string;
  TargetSiteUrlFieldLabel: string;
  TargetSiteUrlFieldDescription: string;
}

declare module 'TssWebPartStrings' {
  const strings: ITssWebPartStrings;
  export = strings;
}
